import { Injectable, computed, inject, signal } from '@angular/core';
import { ArtworkService } from '../../../core/artwork/artwork.service';
import { ColoringPersistenceService } from '../../../core/persistence/coloring-persistence.service';
import { PreferencesService } from '../../../core/preferences/preferences.service';
import {
  ColorProgress,
  ColoringChange,
  ColoringEngine,
  CompletionState,
} from '../../../domain/coloring-engine/coloring-engine';
import { HistoryEntryKind } from '../../../domain/history/command-history';
import { ArtworkId, ColoringColor, ColoringRegion, LoadedArtwork, RegionId } from '../../../domain/models/artwork.model';
import { HistoryService } from './history.service';
import { PaletteService } from './palette.service';
import { RegionSelectionService } from './region-selection.service';

export type SessionStatus = 'idle' | 'loading' | 'ready' | 'error';

/** Herramienta activa: pintar con el número seleccionado o borrar una región completada. */
export type EditorTool = 'fill' | 'erase';

/** Resultado de tocar una región, para que la UI dé la retroalimentación adecuada. */
export type TapOutcome =
  | { readonly kind: 'filled'; readonly regionId: RegionId; readonly colorCompleted: boolean; readonly artworkCompleted: boolean }
  | { readonly kind: 'wrong-color'; readonly regionId: RegionId; readonly required: ColoringColor }
  | { readonly kind: 'already-completed'; readonly regionId: RegionId; readonly required: ColoringColor }
  | { readonly kind: 'erased'; readonly regionId: RegionId }
  | { readonly kind: 'ignored' };

/**
 * Orquesta una partida de coloreado por números: une el motor (dominio), el historial,
 * la paleta, la selección y la persistencia. Las pantallas solo hablan con este servicio.
 * Lo provee la página del editor: una instancia por ilustración abierta.
 */
@Injectable()
export class ColoringSessionService {
  private readonly artworks = inject(ArtworkService);
  private readonly persistence = inject(ColoringPersistenceService);
  private readonly history = inject(HistoryService);
  private readonly palette = inject(PaletteService);
  private readonly selection = inject(RegionSelectionService);
  private readonly preferences = inject(PreferencesService);

  private readonly engineSignal = signal<ColoringEngine | null>(null);
  private openRequest = 0;

  readonly status = signal<SessionStatus>('idle');
  readonly error = signal<string | null>(null);
  readonly artwork = signal<LoadedArtwork | null>(null);
  /** Regiones completadas correctamente. */
  readonly completed = signal<CompletionState>(new Set());
  readonly tool = signal<EditorTool>('fill');
  /** Resaltar las regiones pendientes del número seleccionado. Empieza según la preferencia del usuario. */
  readonly highlightEnabled = signal(this.preferences.highlightPending());

  readonly canUndo = this.history.canUndo;
  readonly canRedo = this.history.canRedo;

  readonly totalRegions = computed(() => this.engineSignal()?.regionCount ?? 0);
  readonly completedRegions = computed(() => this.engineSignal()?.completedCount(this.completed()) ?? 0);
  /** Progreso total entre 0 y 1. */
  readonly progress = computed(() => this.engineSignal()?.progress(this.completed()) ?? 0);
  readonly isArtworkComplete = computed(() => this.engineSignal()?.isComplete(this.completed()) ?? false);
  readonly canReset = computed(() => this.completedRegions() > 0);

  /** Avance por número/color, en el orden de la paleta. */
  readonly colorProgress = computed<readonly ColorProgress[]>(
    () => this.engineSignal()?.colorProgress(this.completed()) ?? [],
  );

  /** Estado completo de cada región: número, color asociado, color actual y completado. */
  readonly regions = computed<readonly ColoringRegion[]>(
    () => this.engineSignal()?.regionStates(this.completed()) ?? [],
  );

  /** Regiones pendientes del número seleccionado (para resaltarlas). */
  readonly highlightedRegions = computed<ReadonlySet<RegionId>>(() => {
    const engine = this.engineSignal();
    const colorId = this.palette.selectedColorId();
    if (!engine || !colorId || !this.highlightEnabled() || this.tool() !== 'fill') {
      return new Set();
    }
    return new Set(engine.pendingRegionsFor(this.completed(), colorId));
  });

  async open(artworkId: ArtworkId): Promise<void> {
    const request = ++this.openRequest;
    this.status.set('loading');
    this.error.set(null);
    try {
      const artwork = await this.artworks.load(artworkId);
      const engine = new ColoringEngine(artwork.definition.palette, artwork.definition.regions);
      const saved = await this.persistence.load(artworkId);
      if (request !== this.openRequest) {
        return; // Se abrió otra ilustración mientras tanto.
      }
      const state = engine.restore(saved?.completedRegions ?? null);
      this.engineSignal.set(engine);
      this.history.clear();
      this.tool.set('fill');
      this.highlightEnabled.set(this.preferences.highlightPending());
      this.completed.set(state);
      this.palette.init(artwork.definition.palette, saved?.selectedColorId ?? null);
      // Si el número recuperado ya está terminado, se pasa al siguiente pendiente.
      this.advanceSelectionIfDone();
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

  /** Número/color que necesita una región, o null si no existe. */
  requiredColorFor(regionId: RegionId): ColoringColor | null {
    const engine = this.engineSignal();
    return engine?.hasRegion(regionId) ? engine.requiredColor(regionId) : null;
  }

  /** Aplica la herramienta activa a la región tocada. */
  tapRegion(regionId: RegionId): TapOutcome {
    return this.tool() === 'erase' ? this.eraseRegion(regionId) : this.fillRegion(regionId);
  }

  /**
   * Rellena la región con el número/color seleccionado, solo si coincide con el de la región.
   * Un color incorrecto no modifica nada.
   */
  fillRegion(regionId: RegionId): TapOutcome {
    const engine = this.engineSignal();
    const colorId = this.palette.selectedColorId();
    if (!engine || this.status() !== 'ready' || !colorId || !engine.hasRegion(regionId)) {
      return { kind: 'ignored' };
    }
    this.selection.select(regionId);
    const result = engine.fill(this.completed(), regionId, colorId);
    if (!result.ok) {
      if ((result.reason === 'wrong-color' || result.reason === 'already-completed') && result.required) {
        return { kind: result.reason, regionId, required: result.required };
      }
      return { kind: 'ignored' };
    }
    this.commit('fill', result.change);
    const colorCompleted = engine.pendingRegionsFor(this.completed(), colorId).length === 0;
    if (colorCompleted) {
      this.advanceSelectionIfDone();
    }
    return { kind: 'filled', regionId, colorCompleted, artworkCompleted: engine.isComplete(this.completed()) };
  }

  /** Devuelve una región completada a su estado inicial (se puede deshacer). */
  eraseRegion(regionId: RegionId): TapOutcome {
    const engine = this.engineSignal();
    if (!engine || this.status() !== 'ready' || !engine.hasRegion(regionId)) {
      return { kind: 'ignored' };
    }
    this.selection.select(regionId);
    const change = engine.clear(this.completed(), regionId);
    if (!change) {
      return { kind: 'ignored' };
    }
    this.commit('clear', change);
    return { kind: 'erased', regionId };
  }

  setTool(tool: EditorTool): void {
    this.tool.set(tool);
  }

  toggleHighlight(): void {
    this.highlightEnabled.update((v) => !v);
  }

  /** Selecciona un número/color de la paleta y vuelve a la herramienta de pintar. */
  selectColor(colorId: string): void {
    if (this.palette.select(colorId)) {
      this.tool.set('fill');
      this.persist();
    }
  }

  undo(): boolean {
    const engine = this.engineSignal();
    const entry = engine ? this.history.takeUndo() : undefined;
    if (!engine || !entry) {
      return false;
    }
    this.completed.set(engine.applyDiffs(this.completed(), entry.diffs, 'backward'));
    this.persist();
    return true;
  }

  redo(): boolean {
    const engine = this.engineSignal();
    const entry = engine ? this.history.takeRedo() : undefined;
    if (!engine || !entry) {
      return false;
    }
    this.completed.set(engine.applyDiffs(this.completed(), entry.diffs, 'forward'));
    this.persist();
    return true;
  }

  /** Devuelve todas las regiones a su estado inicial. Se puede deshacer. */
  reset(): boolean {
    const engine = this.engineSignal();
    const change = engine?.reset(this.completed());
    if (!change) {
      return false;
    }
    this.selection.select(null);
    this.commit('reset', change);
    return true;
  }

  /** Guarda de inmediato lo pendiente. Llamar al salir del editor. */
  flush(): Promise<void> {
    return this.persistence.flush();
  }

  /**
   * Guardado explícito (botón "Guardar"): escribe el estado actual aunque no haya cambios pendientes.
   * @throws Error si no se pudo escribir.
   */
  async saveNow(): Promise<void> {
    if (this.status() !== 'ready') {
      return;
    }
    this.persist();
    await this.persistence.flush();
    const error = this.persistence.lastError();
    if (this.persistence.status() === 'error') {
      throw new Error(error ?? 'No se pudo guardar');
    }
  }

  private commit(kind: HistoryEntryKind, change: ColoringChange): void {
    this.completed.set(change.state);
    this.history.record({ kind, diffs: change.diffs });
    this.persist();
  }

  /** Si el número seleccionado ya no tiene regiones pendientes, selecciona el siguiente que sí tenga. */
  private advanceSelectionIfDone(): void {
    const engine = this.engineSignal();
    const current = this.palette.selectedColorId();
    if (!engine || (current && engine.pendingRegionsFor(this.completed(), current).length > 0)) {
      return;
    }
    const colors = engine.palette.colors;
    const start = Math.max(0, colors.findIndex((c) => c.id === current));
    for (let i = 1; i <= colors.length; i++) {
      const candidate = colors[(start + i) % colors.length];
      if (engine.pendingRegionsFor(this.completed(), candidate.id).length > 0) {
        this.palette.select(candidate.id);
        return;
      }
    }
  }

  private persist(): void {
    const engine = this.engineSignal();
    const artwork = this.artwork();
    if (!engine || !artwork) {
      return;
    }
    const state = this.completed();
    this.persistence.schedule({
      artworkId: artwork.definition.id,
      artworkVersion: artwork.definition.version,
      completedRegions: engine.snapshot(state),
      selectedColorId: this.palette.selectedColorId(),
      completedCount: engine.completedCount(state),
      totalRegions: engine.regionCount,
      updatedAt: Date.now(),
    });
  }
}
