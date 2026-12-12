import { Injectable, computed, inject, signal } from '@angular/core';
import { ColoringEngine } from '../../domain/coloring-engine/coloring-engine';
import {
  ArtworkFacts,
  ArtworkProgressFacts,
  CategorySummary,
  LibraryEntry,
  categorySummaries,
  createLibraryEntry,
  gallerySections,
  libraryStats,
  recentEntries,
  recommendedEntries,
} from '../../domain/library/library';
import { ArtworkCatalog, ArtworkId, Category, CategoryId } from '../../domain/models/artwork.model';
import { SavedProgress } from '../../domain/ports/progress.repository';
import { ArtworkService } from '../artwork/artwork.service';
import { ColoringPersistenceService } from '../persistence/coloring-persistence.service';

export type LibraryStatus = 'idle' | 'loading' | 'ready' | 'error';

const HOME_LIST_LIMIT = 8;

/**
 * Biblioteca del usuario: el catálogo combinado con el progreso guardado.
 * Alimenta Inicio, Categorías, Galería y Perfil. Las reglas (recientes, recomendadas,
 * estadísticas) están en el dominio; este servicio solo reúne los datos.
 *
 * El progreso se valida con el motor de coloreado: solo cuentan las regiones que existen
 * en la versión actual de cada ilustración.
 */
@Injectable({ providedIn: 'root' })
export class LibraryService {
  private readonly artworks = inject(ArtworkService);
  private readonly persistence = inject(ColoringPersistenceService);
  private refreshRequest = 0;

  readonly status = signal<LibraryStatus>('idle');
  readonly error = signal<string | null>(null);
  /** El catálogo se leyó, pero no el progreso guardado. */
  readonly progressError = signal<string | null>(null);
  readonly categories = signal<readonly Category[]>([]);
  readonly entries = signal<readonly LibraryEntry[]>([]);

  readonly featured = computed(() => this.entries().filter((e) => e.artwork.featured));
  readonly recent = computed(() => recentEntries(this.entries(), HOME_LIST_LIMIT));
  readonly recommended = computed(() => recommendedEntries(this.entries(), HOME_LIST_LIMIT));
  readonly gallery = computed(() => gallerySections(this.entries()));
  readonly stats = computed(() => libraryStats(this.entries()));
  readonly categorySummaries = computed<readonly CategorySummary[]>(() =>
    categorySummaries(this.categories(), this.entries()),
  );

  category(id: CategoryId): Category | null {
    return this.categories().find((c) => c.id === id) ?? null;
  }

  /**
   * Vuelve a leer catálogo y progreso. Las pantallas lo llaman al entrar.
   * Mientras tanto se siguen mostrando los datos anteriores.
   */
  async refresh(): Promise<void> {
    const request = ++this.refreshRequest;
    if (this.status() !== 'ready') {
      this.status.set('loading');
    }
    let catalog: ArtworkCatalog;
    try {
      catalog = await this.artworks.getCatalog();
    } catch (e) {
      console.error('[library] No se pudo cargar el catálogo', e);
      if (request === this.refreshRequest) {
        this.error.set(e instanceof Error ? e.message : String(e));
        this.status.set('error');
      }
      return;
    }

    let saved: readonly SavedProgress[] = [];
    let progressError: string | null = null;
    try {
      // Espera a que se escriba lo pendiente para mostrar el progreso real.
      await this.persistence.flush();
      saved = await this.persistence.listAll();
    } catch (e) {
      console.error('[library] No se pudo leer el progreso', e);
      progressError = e instanceof Error ? e.message : String(e);
    }

    const loaded = await Promise.allSettled(catalog.artworks.map((a) => this.artworks.load(a.id)));
    if (request !== this.refreshRequest) {
      return; // Hay una actualización más reciente en curso.
    }

    const savedById = new Map<ArtworkId, SavedProgress>(saved.map((p) => [p.artworkId, p]));
    const entries = catalog.artworks.map((artwork, order) => {
      const result = loaded[order];
      const definition = result.status === 'fulfilled' ? result.value.definition : null;
      const progress = savedById.get(artwork.id) ?? null;
      let facts: ArtworkFacts | null = null;
      let progressFacts: ArtworkProgressFacts | null = null;
      if (definition) {
        const engine = new ColoringEngine(definition.palette, definition.regions);
        facts = { totalRegions: engine.regionCount, colorCount: definition.palette.colors.length };
        if (progress) {
          progressFacts = {
            completedRegions: engine.snapshot(engine.restore(progress.completedRegions)),
            totalRegions: engine.regionCount,
            updatedAt: progress.updatedAt,
          };
        }
      } else if (progress) {
        progressFacts = {
          completedRegions: progress.completedRegions,
          totalRegions: progress.totalRegions,
          updatedAt: progress.updatedAt,
        };
      }
      return createLibraryEntry(artwork, order, facts, progressFacts);
    });

    this.categories.set(catalog.categories);
    this.entries.set(entries);
    this.progressError.set(progressError);
    this.error.set(null);
    this.status.set('ready');
  }
}
