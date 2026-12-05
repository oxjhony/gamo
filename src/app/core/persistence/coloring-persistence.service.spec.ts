import { TestBed } from '@angular/core/testing';
import { SavedProgress } from '../../domain/ports/progress.repository';
import { InMemoryProgressRepository } from '../../data/in-memory/in-memory.repositories';
import { AUTOSAVE_DEBOUNCE_MS, ColoringPersistenceService } from './coloring-persistence.service';
import { PROGRESS_REPOSITORY } from './persistence.tokens';

const progress = (fills: Record<string, `#${string}`>): SavedProgress => ({
  artworkId: 'cat-01',
  artworkVersion: 1,
  fills,
  coloredRegions: Object.keys(fills).length,
  totalRegions: 23,
  updatedAt: Date.now(),
});

describe('ColoringPersistenceService', () => {
  let repo: InMemoryProgressRepository;
  let service: ColoringPersistenceService;

  beforeEach(() => {
    vi.useFakeTimers();
    repo = new InMemoryProgressRepository();
    TestBed.configureTestingModule({ providers: [{ provide: PROGRESS_REPOSITORY, useValue: repo }] });
    service = TestBed.inject(ColoringPersistenceService);
  });

  afterEach(() => vi.useRealTimers());

  it('guarda tras el debounce, solo el estado más reciente', async () => {
    service.schedule(progress({ head: '#ff0000' }));
    service.schedule(progress({ head: '#00ff00' }));
    expect(service.status()).toBe('pending');
    expect(repo.saveCount).toBe(0);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DEBOUNCE_MS + 10);
    expect(repo.saveCount).toBe(1);
    expect(repo.store.get('cat-01')!.fills).toEqual({ head: '#00ff00' });
    expect(service.status()).toBe('saved');
  });

  it('flush escribe de inmediato sin esperar al debounce', async () => {
    service.schedule(progress({ head: '#ff0000' }));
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
    service.schedule(progress({ head: '#ff0000' }));
    const flushing = service.flush();
    service.schedule(progress({ head: '#0000ff' }));
    release();
    await flushing;
    await service.flush();
    expect(repo.store.get('cat-01')!.fills).toEqual({ head: '#0000ff' });
  });

  it('si falla, informa el error y reintenta en el siguiente flush', async () => {
    const original = repo.save.bind(repo);
    repo.save = async () => {
      throw new Error('disco lleno');
    };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    service.schedule(progress({ head: '#ff0000' }));
    await service.flush();
    expect(service.status()).toBe('error');
    expect(service.lastError()).toBe('disco lleno');
    repo.save = original;
    await service.flush();
    expect(service.status()).toBe('saved');
    expect(repo.store.get('cat-01')!.fills).toEqual({ head: '#ff0000' });
    spy.mockRestore();
  });
});
