import { Injectable, computed, inject, signal } from '@angular/core';
import { ArtworkService } from '../../../core/artwork/artwork.service';
import { ColoringPersistenceService } from '../../../core/persistence/coloring-persistence.service';
import { ColorMap, ColoringEngine, FillDiff } from '../../../domain/coloring-engine/coloring-engine';
import { HistoryEntryKind } from '../../../domain/history/command-history';
import { ArtworkId, LoadedArtwork, RegionId, RegionState } from '../../../domain/models/artwork.model';
import { HistoryService } from './history.service';
import { PaletteService } from './palette.service';
import { RegionSelectionService } from './region-selection.service';

export type SessionStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * Orquesta una sesión de coloreado: une el motor (dominio), el historial, la paleta,
 * la selección y la persistencia. Las pantallas solo hablan con este servicio.
 * Lo provee la página del editor: una instancia por ilustración abierta.
 */
@Injectable()
export class ColoringSessionService {
  private readonly artworks = inject(ArtworkService);
  private readonly persistence = inject(ColoringPersistenceService);
  private readonly history = inject(HistoryService);
  private readonly palette = inject(PaletteService);
  private readonly selection = inject(RegionSelectionService);

  private engine: ColoringEngine | null = null;
  private openRequest = 0;

  readonly status = signal<SessionStatus>('idle');
  readonly error = signal<string | null>(null);
  readonly artwork = signal<LoadedArtwork | null>(null);
  readonly colors = signal<ColorMap>(new Map());

  readonly canUndo = this.history.canUndo;
  readonly canRedo = this.history.canRedo;
  readonly totalRegions = computed(() => this.artwork()?.definition.regions.length ?? 0);
  readonly coloredRegions = computed(() => {
    const colors = this.colors();
    return this.engine && this.artwork() ? this.engine.coloredCount(colors) : 0;
  });
  readonly canReset = computed(() => this.coloredRegions() > 0);

  /** Estado completo de cada región: definición + color actual. */
  readonly regions = computed<readonly RegionState[]>(() => {
    const art = this.artwork();
    const colors = this.colors();
    if (!art) {
      return [];
    }
    return art.definition.regions.map((r) => ({ ...r, currentColor: colors.get(r.id) ?? r.initialColor }));
  });

  async open(artworkId: ArtworkId): Promise<void> {
    const request = ++this.openRequest;
    this.status.set('loading');
    this.error.set(null);
    try {
      const artwork = await this.artworks.load(artworkId);
      const engine = new ColoringEngine(artwork.definition.regions);
      const [saved] = await Promise.all([
        this.persistence.load(artworkId),
        this.palette.init(artwork.definition.palette),
      ]);
      if (request !== this.openRequest) {
        return; // Se abrió otra ilustración mientras tanto.
      }
      this.engine = engine;
      this.history.clear();
      this.colors.set(engine.restore(saved?.fills ?? null));
      this.artwork.set(artwork);
      this.status.set('ready');
    } catch (error) {
      if (request !== this.openRequest) {
        return;
      }
      console.error('[session] No se pudo abrir la ilustración', error);
      this.error.set(error instanceof Error ? error.message : String(error));
      this.status.set('error');
    }
  }

  /**
   * Rellena la región con el color seleccionado en la paleta.
   * @returns true si el color cambió.
   */
  fillRegion(regionId: RegionId): boolean {
    const engine = this.engine;
    if (!engine || this.status() !== 'ready' || !engine.hasRegion(regionId)) {
      return false;
    }
    this.selection.select(regionId);
    const change = engine.fill(this.colors(), regionId, this.palette.selected());
    if (!change) {
      return false;
    }
    this.commit('fill', change.colors, change.diffs);
    return true;
  }

  undo(): boolean {
    const engine = this.engine;
    const entry = engine ? this.history.takeUndo() : undefined;
    if (!engine || !entry) {
      return false;
    }
    this.colors.set(engine.applyDiffs(this.colors(), entry.diffs, 'backward'));
    this.persist();
    return true;
  }

  redo(): boolean {
    const engine = this.engine;
    const entry = engine ? this.history.takeRedo() : undefined;
    if (!engine || !entry) {
      return false;
    }
    this.colors.set(engine.applyDiffs(this.colors(), entry.diffs, 'forward'));
    this.persist();
    return true;
  }

  /** Devuelve todas las regiones a su color inicial. Se puede deshacer. */
  reset(): boolean {
    const engine = this.engine;
    const change = engine?.reset(this.colors());
    if (!change) {
      return false;
    }
    this.selection.select(null);
    this.commit('reset', change.colors, change.diffs);
    return true;
  }

  /** Guarda de inmediato lo pendiente. Llamar al salir del editor. */
  flush(): Promise<void> {
    return this.persistence.flush();
  }

  private commit(kind: HistoryEntryKind, colors: ColorMap, diffs: readonly FillDiff[]): void {
    this.colors.set(colors);
    this.history.record({ kind, diffs });
    this.persist();
  }

  private persist(): void {
    const engine = this.engine;
    const artwork = this.artwork();
    if (!engine || !artwork) {
      return;
    }
    const colors = this.colors();
    this.persistence.schedule({
      artworkId: artwork.definition.id,
      artworkVersion: artwork.definition.version,
      fills: engine.snapshot(colors),
      coloredRegions: engine.coloredCount(colors),
      totalRegions: engine.regionCount,
      updatedAt: Date.now(),
    });
  }
}
