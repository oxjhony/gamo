/**
 * Biblioteca del usuario: cruza el catálogo con el progreso guardado.
 * Reglas de "recientes", "recomendadas", galería y estadísticas.
 * TypeScript puro: sin Angular ni DOM.
 */
import { ArtworkSummary, Category, CategoryId, RegionId } from '../models/artwork.model';

export type ArtworkStatus = 'new' | 'in-progress' | 'completed';

/** Datos de la ilustración que solo se conocen tras cargar sus metadatos. */
export interface ArtworkFacts {
  readonly totalRegions: number;
  readonly colorCount: number;
}

/** Progreso guardado, ya filtrado a las regiones que existen en la versión actual. */
export interface ArtworkProgressFacts {
  readonly completedRegions: readonly RegionId[];
  /** Total guardado: se usa solo si no se pudieron cargar los metadatos. */
  readonly totalRegions: number;
  readonly updatedAt: number;
}

export interface LibraryEntry {
  readonly artwork: ArtworkSummary;
  /** Posición en el catálogo, para desempatar de forma estable. */
  readonly order: number;
  /** null si no se conoce (metadatos sin cargar y sin progreso guardado). */
  readonly totalRegions: number | null;
  readonly colorCount: number | null;
  readonly completedRegions: readonly RegionId[];
  readonly completedCount: number;
  /** Entre 0 y 1. */
  readonly progress: number;
  readonly status: ArtworkStatus;
  /** Última edición (epoch ms) o null si nunca se abrió. */
  readonly updatedAt: number | null;
}

export function createLibraryEntry(
  artwork: ArtworkSummary,
  order: number,
  facts: ArtworkFacts | null,
  saved: ArtworkProgressFacts | null,
): LibraryEntry {
  const totalRegions = facts?.totalRegions ?? saved?.totalRegions ?? null;
  const completedRegions = saved?.completedRegions ?? [];
  const completedCount = totalRegions === null ? completedRegions.length : Math.min(completedRegions.length, totalRegions);
  const progress = totalRegions ? completedCount / totalRegions : 0;
  let status: ArtworkStatus = 'new';
  if (totalRegions && completedCount >= totalRegions) {
    status = 'completed';
  } else if (completedCount > 0) {
    status = 'in-progress';
  }
  return {
    artwork,
    order,
    totalRegions,
    colorCount: facts?.colorCount ?? null,
    completedRegions,
    completedCount,
    progress,
    status,
    updatedAt: saved?.updatedAt ?? null,
  };
}

const byRecent = (a: LibraryEntry, b: LibraryEntry): number => (b.updatedAt ?? 0) - (a.updatedAt ?? 0) || a.order - b.order;

/** Ilustraciones abiertas o editadas, de la más reciente a la más antigua. */
export function recentEntries(entries: readonly LibraryEntry[], limit = Number.POSITIVE_INFINITY): LibraryEntry[] {
  return entries.filter((e) => e.updatedAt !== null).sort(byRecent).slice(0, limit);
}

/**
 * Recomendaciones: ilustraciones que el usuario aún no ha abierto.
 * Primero las de las categorías en las que más ha coloreado; después, las de menos regiones
 * (más sencillas para empezar); por último, el orden del catálogo.
 */
export function recommendedEntries(entries: readonly LibraryEntry[], limit = Number.POSITIVE_INFINITY): LibraryEntry[] {
  const affinity = new Map<CategoryId, number>();
  for (const e of entries) {
    if (e.updatedAt !== null) {
      affinity.set(e.artwork.categoryId, (affinity.get(e.artwork.categoryId) ?? 0) + 1 + e.progress);
    }
  }
  return entries
    .filter((e) => e.updatedAt === null && e.status === 'new')
    .sort(
      (a, b) =>
        (affinity.get(b.artwork.categoryId) ?? 0) - (affinity.get(a.artwork.categoryId) ?? 0) ||
        (a.totalRegions ?? Number.MAX_SAFE_INTEGER) - (b.totalRegions ?? Number.MAX_SAFE_INTEGER) ||
        a.order - b.order,
    )
    .slice(0, limit);
}

export interface GallerySections {
  readonly completed: readonly LibraryEntry[];
  /** Abiertas o empezadas y sin terminar. */
  readonly pending: readonly LibraryEntry[];
}

/** Galería: dibujos terminados y pendientes, de la edición más reciente a la más antigua. */
export function gallerySections(entries: readonly LibraryEntry[]): GallerySections {
  const touched = recentEntries(entries);
  return {
    completed: touched.filter((e) => e.status === 'completed'),
    pending: touched.filter((e) => e.status !== 'completed'),
  };
}

export interface LibraryStats {
  readonly totalArtworks: number;
  readonly completedArtworks: number;
  readonly inProgressArtworks: number;
  readonly coloredRegions: number;
  /** Regiones de todas las ilustraciones cuyo total se conoce. */
  readonly totalRegions: number;
  /** Regiones coloreadas / regiones totales, entre 0 y 1. */
  readonly overallProgress: number;
}

export function libraryStats(entries: readonly LibraryEntry[]): LibraryStats {
  let coloredRegions = 0;
  let totalRegions = 0;
  for (const e of entries) {
    coloredRegions += e.completedCount;
    totalRegions += e.totalRegions ?? 0;
  }
  return {
    totalArtworks: entries.length,
    completedArtworks: entries.filter((e) => e.status === 'completed').length,
    inProgressArtworks: entries.filter((e) => e.status === 'in-progress').length,
    coloredRegions,
    totalRegions,
    overallProgress: totalRegions > 0 ? coloredRegions / totalRegions : 0,
  };
}

export interface CategorySummary {
  readonly category: Category;
  readonly artworkCount: number;
  readonly completedCount: number;
  /** Regiones coloreadas / regiones de la categoría, entre 0 y 1. */
  readonly progress: number;
}

/** Resumen por categoría, en el orden del catálogo. Incluye las categorías sin ilustraciones. */
export function categorySummaries(categories: readonly Category[], entries: readonly LibraryEntry[]): CategorySummary[] {
  return categories.map((category) => {
    const stats = libraryStats(entries.filter((e) => e.artwork.categoryId === category.id));
    return {
      category,
      artworkCount: stats.totalArtworks,
      completedCount: stats.completedArtworks,
      progress: stats.overallProgress,
    };
  });
}
