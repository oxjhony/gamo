import { TestBed } from '@angular/core/testing';
import { SavedProgress } from '../../domain/ports/progress.repository';
import { InMemoryProgressJournal, InMemoryProgressRepository } from '../../data/in-memory/in-memory.repositories';
import { AUTOSAVE_DEBOUNCE_MS, ColoringPersistenceService } from './coloring-persistence.service';
import { PROGRESS_JOURNAL, PROGRESS_REPOSITORY } from './persistence.tokens';

const progress = (completed: string[], updatedAt = Date.now()): SavedProgress => ({
  artworkId: 'cat-01',
  artworkVersion: 2,
  completedRegions: completed,
  selectedColorId: 'fur',
  completedCount: completed.length,
  totalRegions: 23,
  updatedAt,
});

describe('ColoringPersistenceService', () => {
  let repo: InMemoryProgressRepository;
  let journal: InMemoryProgressJournal;
  let service: ColoringPersistenceService;

  beforeEach(() => {
    vi.useFakeTimers();
    repo = new InMemoryProgressRepository();
    journal = new InMemoryProgressJournal();
    TestBed.configureTestingModule({
      providers: [
        { provide: PROGRESS_REPOSITORY, useValue: repo },
        { provide: PROGRESS_JOURNAL, useValue: journal },
      ],
    });
    service = TestBed.inject(ColoringPersistenceService);
  });

  /** Simula reabrir la app: servicio nuevo sobre la misma base de datos y el mismo diario. */
  function reopen(): ColoringPersistenceService {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: PROGRESS_REPOSITORY, useValue: repo },
        { provide: PROGRESS_JOURNAL, useValue: journal },
      ],
    });
    return TestBed.inject(ColoringPersistenceService);
  }

  afterEach(() => vi.useRealTimers());

  it('guarda tras el debounce, solo el estado más reciente', async () => {
    service.schedule(progress(['head']));
    service.schedule(progress(['head', 'body']));
    expect(service.status()).toBe('pending');
    expect(repo.saveCount).toBe(0);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DEBOUNCE_MS + 10);
    expect(repo.saveCount).toBe(1);
    expect(repo.store.get('cat-01')!.completedRegions).toEqual(['head', 'body']);
    expect(service.status()).toBe('saved');
  });

  it('flush escribe de inmediato sin esperar al debounce', async () => {
    service.schedule(progress(['head']));
    await service.flush();
    expect(repo.saveCount).toBe(1);
    expect(service.hasPendingChanges).toBe(false);
  });

  it('no pierde cambios que llegan durante una escritura', async () => {
    let release!: () => void;
    const original = repo.save.bind(repo);
    let calls = 0;
    repo.save = async (p) => {
      calls++;
      if (calls === 1) {
        await new Promise<void>((r) => (release = r));
      }
      return original(p);
    };
    service.schedule(progress(['head']));
    const flushing = service.flush();
    service.schedule(progress(['head', 'tail']));
    release();
    await flushing;
    await service.flush();
    expect(repo.store.get('cat-01')!.completedRegions).toEqual(['head', 'tail']);
  });

  it('si falla, informa el error y reintenta en el siguiente flush', async () => {
    const original = repo.save.bind(repo);
    repo.save = async () => {
      throw new Error('disco lleno');
    };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    service.schedule(progress(['head']));
    await service.flush();
    expect(service.status()).toBe('error');
    expect(service.lastError()).toBe('disco lleno');
    repo.save = original;
    await service.flush();
    expect(service.status()).toBe('saved');
    expect(repo.store.get('cat-01')!.completedRegions).toEqual(['head']);
    spy.mockRestore();
  });

  describe('cierre inesperado (diario)', () => {
    it('cada cambio se anota al instante en el diario y sale de él al confirmarse en la base de datos', async () => {
      service.schedule(progress(['head'], 10));
      expect(journal.entries.get('cat-01')!.completedRegions).toEqual(['head']);
      expect(repo.saveCount).toBe(0);
      await service.flush();
      expect(repo.store.get('cat-01')!.completedRegions).toEqual(['head']);
      expect(journal.entries.size).toBe(0);
    });

    it('si la app se cierra antes de escribir, al reabrir se recupera del diario y se guarda en la base de datos', async () => {
      await repo.save(progress(['head'], 10));
      service.schedule(progress(['head', 'body'], 20)); // Se cierra antes del debounce.
      const reopened = reopen();
      const loaded = await reopened.load('cat-01');
      expect(loaded!.completedRegions).toEqual(['head', 'body']);
      expect(repo.store.get('cat-01')!.completedRegions).toEqual(['head', 'body']);
      expect(journal.entries.size).toBe(0);
      expect((await reopened.listAll()).map((p) => p.completedRegions)).toEqual([['head', 'body']]);
    });

    it('no pisa la base de datos con una entrada del diario más antigua', async () => {
      journal.write(progress(['head'], 10));
      await repo.save(progress(['head', 'body', 'tail'], 30));
      const loaded = await reopen().load('cat-01');
      expect(loaded!.completedRegions).toEqual(['head', 'body', 'tail']);
      expect(journal.entries.size).toBe(0);
    });

    it('si la recuperación falla, el progreso del diario se sigue usando', async () => {
      journal.write(progress(['head'], 10));
      const reopened = reopen();
      repo.save = async () => {
        throw new Error('disco lleno');
      };
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      expect((await reopened.load('cat-01'))!.completedRegions).toEqual(['head']);
      expect((await reopened.listAll()).length).toBe(1);
      expect(journal.entries.size).toBe(1);
      warn.mockRestore();
    });
  });
});
