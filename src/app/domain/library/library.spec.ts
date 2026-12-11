import { ArtworkSummary } from '../models/artwork.model';
import {
  categorySummaries,
  createLibraryEntry,
  gallerySections,
  libraryStats,
  recentEntries,
  recommendedEntries,
} from './library';

const art = (id: string, categoryId = 'animales'): ArtworkSummary => ({
  id,
  title: id,
  thumbnailUrl: `${id}.svg`,
  categoryId,
  featured: false,
});

const ids = (list: readonly { artwork: ArtworkSummary }[]): string[] => list.map((e) => e.artwork.id);

describe('createLibraryEntry', () => {
  it('sin progreso guardado es nueva', () => {
    const e = createLibraryEntry(art('a'), 0, { totalRegions: 10, colorCount: 3 }, null);
    expect(e).toMatchObject({ status: 'new', completedCount: 0, progress: 0, totalRegions: 10, updatedAt: null });
  });

  it('con regiones completadas está en curso y calcula el progreso', () => {
    const e = createLibraryEntry(art('a'), 0, { totalRegions: 4, colorCount: 2 }, {
      completedRegions: ['r1'],
      totalRegions: 4,
      updatedAt: 5,
    });
    expect(e).toMatchObject({ status: 'in-progress', completedCount: 1, progress: 0.25, updatedAt: 5 });
  });

  it('con todas las regiones completadas está terminada', () => {
    const e = createLibraryEntry(art('a'), 0, { totalRegions: 2, colorCount: 1 }, {
      completedRegions: ['r1', 'r2'],
      totalRegions: 2,
      updatedAt: 5,
    });
    expect(e.status).toBe('completed');
    expect(e.progress).toBe(1);
  });

  it('abierta sin colorear (o restablecida) sigue siendo nueva pero tiene fecha', () => {
    const e = createLibraryEntry(art('a'), 0, { totalRegions: 2, colorCount: 1 }, {
      completedRegions: [],
      totalRegions: 2,
      updatedAt: 7,
    });
    expect(e.status).toBe('new');
    expect(e.updatedAt).toBe(7);
  });

  it('sin metadatos usa el total guardado', () => {
    const e = createLibraryEntry(art('a'), 0, null, { completedRegions: ['r1'], totalRegions: 2, updatedAt: 1 });
    expect(e.totalRegions).toBe(2);
    expect(e.progress).toBe(0.5);
  });
});

describe('listas de la biblioteca', () => {
  const facts = (n: number) => ({ totalRegions: n, colorCount: 2 });
  const entries = [
    createLibraryEntry(art('gato'), 0, facts(10), { completedRegions: ['x'], totalRegions: 10, updatedAt: 100 }),
    createLibraryEntry(art('perro'), 1, facts(30), null),
    createLibraryEntry(art('coche', 'vehiculos'), 2, facts(5), null),
    createLibraryEntry(art('loro'), 3, facts(8), null),
    createLibraryEntry(art('flor', 'naturaleza'), 4, facts(2), { completedRegions: ['a', 'b'], totalRegions: 2, updatedAt: 200 }),
  ];

  it('recientes: solo las abiertas, de la más reciente a la más antigua', () => {
    expect(ids(recentEntries(entries))).toEqual(['flor', 'gato']);
    expect(ids(recentEntries(entries, 1))).toEqual(['flor']);
  });

  it('recomendadas: no abiertas, primero las categorías con actividad y luego las más sencillas', () => {
    // "animales" y "naturaleza" tienen actividad; "naturaleza" no tiene más ilustraciones nuevas.
    expect(ids(recommendedEntries(entries))).toEqual(['loro', 'perro', 'coche']);
  });

  it('galería: terminadas y pendientes', () => {
    const g = gallerySections(entries);
    expect(ids(g.completed)).toEqual(['flor']);
    expect(ids(g.pending)).toEqual(['gato']);
  });

  it('estadísticas generales', () => {
    expect(libraryStats(entries)).toEqual({
      totalArtworks: 5,
      completedArtworks: 1,
      inProgressArtworks: 1,
      coloredRegions: 3,
      totalRegions: 55,
      overallProgress: 3 / 55,
    });
  });

  it('resumen por categoría, incluidas las vacías', () => {
    const summary = categorySummaries(
      [
        { id: 'animales', title: 'Animales' },
        { id: 'paisajes', title: 'Paisajes' },
      ],
      entries,
    );
    expect(summary.map((s) => [s.category.id, s.artworkCount, s.completedCount])).toEqual([
      ['animales', 3, 0],
      ['paisajes', 0, 0],
    ]);
    expect(summary[1].progress).toBe(0);
  });
});
