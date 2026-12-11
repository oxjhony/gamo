import { TestBed } from '@angular/core/testing';
import { CAT_ID, FileArtworkSource } from '../../../testing/cat-artwork';
import { InMemoryProgressRepository } from '../../data/in-memory/in-memory.repositories';
import { ARTWORK_SOURCE } from '../artwork/artwork.tokens';
import { PROGRESS_REPOSITORY } from '../persistence/persistence.tokens';
import { LibraryService } from './library.service';

describe('LibraryService', () => {
  let repo: InMemoryProgressRepository;
  let library: LibraryService;

  beforeEach(() => {
    repo = new InMemoryProgressRepository();
    TestBed.configureTestingModule({
      providers: [
        { provide: ARTWORK_SOURCE, useClass: FileArtworkSource },
        { provide: PROGRESS_REPOSITORY, useValue: repo },
      ],
    });
    library = TestBed.inject(LibraryService);
  });

  it('sin progreso: la ilustración es nueva, recomendada y con su total real de regiones', async () => {
    await library.refresh();
    expect(library.status()).toBe('ready');
    const [entry] = library.entries();
    expect(entry).toMatchObject({ status: 'new', totalRegions: 23, colorCount: 9, completedCount: 0 });
    expect(library.recommended().map((e) => e.artwork.id)).toEqual([CAT_ID]);
    expect(library.recent()).toEqual([]);
    expect(library.featured().map((e) => e.artwork.id)).toEqual([CAT_ID]);
  });

  it('usa el progreso guardado e ignora regiones que ya no existen', async () => {
    await repo.save({
      artworkId: CAT_ID,
      artworkVersion: 1,
      completedRegions: ['head', 'body', 'region-borrada'],
      selectedColorId: null,
      completedCount: 3,
      totalRegions: 23,
      updatedAt: 1000,
    });
    await library.refresh();
    const [entry] = library.entries();
    expect(entry.completedCount).toBe(2);
    expect(entry.status).toBe('in-progress');
    expect(library.recent().map((e) => e.artwork.id)).toEqual([CAT_ID]);
    expect(library.gallery().pending.map((e) => e.artwork.id)).toEqual([CAT_ID]);
    expect(library.stats()).toMatchObject({ coloredRegions: 2, totalRegions: 23, inProgressArtworks: 1 });
    expect(library.categorySummaries()[0]).toMatchObject({ artworkCount: 1, completedCount: 0 });
  });
});
