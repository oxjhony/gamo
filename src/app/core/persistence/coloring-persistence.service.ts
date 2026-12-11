import { Injectable, inject, signal } from '@angular/core';
import { ArtworkId } from '../../domain/models/artwork.model';
import { SavedProgress } from '../../domain/ports/progress.repository';
import { PROGRESS_JOURNAL, PROGRESS_REPOSITORY } from './persistence.tokens';

export type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

/** Espera tras el último cambio antes de escribir. Agrupa ráfagas de toques en una escritura. */
export const AUTOSAVE_DEBOUNCE_MS = 400;

/**
 * Servicio de persistencia del progreso de coloreado (guardado automático).
 *
 * - `schedule()` recuerda el último estado y lo escribe tras un breve debounce.
 * - Nunca hay dos escrituras simultáneas: si llega un cambio mientras se guarda,
 *   se escribe otra vez al terminar, con el estado más reciente.
 * - `flush()` escribe de inmediato lo pendiente. Se llama al salir del editor,
 *   al pasar la app a segundo plano y al cerrar la página.
 * - Cada cambio se anota además, de forma síncrona, en un diario (`PROGRESS_JOURNAL`). Si la app
 *   se cierra de golpe antes de la escritura asíncrona, al volver a abrirla se recupera del diario.
 */
@Injectable({ providedIn: 'root' })
export class ColoringPersistenceService {
  private readonly repository = inject(PROGRESS_REPOSITORY);
  private readonly journal = inject(PROGRESS_JOURNAL);

  readonly status = signal<SaveStatus>('idle');
  readonly lastError = signal<string | null>(null);

  private pending: SavedProgress | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inFlight: Promise<void> | null = null;
  private recovery: Promise<void> | null = null;

  /** Progreso guardado de una ilustración: el más reciente entre la base de datos y el diario. */
  async load(artworkId: ArtworkId): Promise<SavedProgress | null> {
    await this.recoverJournal();
    const stored = await this.repository.load(artworkId);
    const journaled = this.journal.readAll().find((p) => p.artworkId === artworkId) ?? null;
    return newest(stored, journaled);
  }

  /** Todo el progreso guardado, de lo más reciente a lo más antiguo, incluido lo que siga en el diario. */
  async listAll(): Promise<readonly SavedProgress[]> {
    await this.recoverJournal();
    const byId = new Map((await this.repository.listAll()).map((p) => [p.artworkId, p]));
    for (const entry of this.journal.readAll()) {
      byId.set(entry.artworkId, newest(byId.get(entry.artworkId) ?? null, entry)!);
    }
    return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  }

  schedule(progress: SavedProgress): void {
    // Primero el diario (síncrono): así el cambio sobrevive aunque la app se cierre ahora mismo.
    this.journal.write(progress);
    this.pending = progress;
    this.status.set('pending');
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.drain();
    }, AUTOSAVE_DEBOUNCE_MS);
  }

  /** Escribe ya lo pendiente y espera a que termine cualquier escritura en curso. */
  async flush(): Promise<void> {
    this.clearTimer();
    await this.drain();
  }

  get hasPendingChanges(): boolean {
    return this.pending !== null || this.inFlight !== null;
  }

  private async drain(): Promise<void> {
    while (this.inFlight || this.pending) {
      if (this.inFlight) {
        await this.inFlight;
        continue;
      }
      const toSave = this.pending as SavedProgress;
      this.pending = null;
      this.status.set('saving');
      this.inFlight = this.repository.save(toSave).then(
        () => {
          this.lastError.set(null);
          // Confirmado en la base de datos: sale del diario (salvo que ya haya un cambio más nuevo).
          this.journal.clear(toSave.artworkId, toSave.updatedAt);
          if (!this.pending) {
            this.status.set('saved');
          }
        },
        (error: unknown) => {
          console.error('[autosave] No se pudo guardar el progreso', error);
          this.lastError.set(error instanceof Error ? error.message : String(error));
          this.status.set('error');
          // Se conserva para reintentar en el próximo cambio o flush, salvo que haya uno más nuevo.
          this.pending ??= toSave;
        },
      );
      try {
        await this.inFlight;
      } finally {
        this.inFlight = null;
      }
      if (this.status() === 'error') {
        // No se reintenta en bucle: se espera al siguiente schedule() o flush().
        return;
      }
    }
  }

  /**
   * Tras un cierre brusco, pasa a la base de datos lo que el diario tenga más nuevo.
   * Se ejecuta una vez, antes de la primera lectura. Si una entrada no se puede guardar,
   * se queda en el diario y `load`/`listAll` la siguen teniendo en cuenta.
   */
  private recoverJournal(): Promise<void> {
    this.recovery ??= (async () => {
      for (const entry of this.journal.readAll()) {
        try {
          const stored = await this.repository.load(entry.artworkId);
          if (!stored || stored.updatedAt < entry.updatedAt) {
            await this.repository.save(entry);
          }
          this.journal.clear(entry.artworkId, entry.updatedAt);
        } catch (error) {
          console.warn('[autosave] No se pudo recuperar el progreso del diario', entry.artworkId, error);
        }
      }
    })();
    return this.recovery;
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}

function newest(a: SavedProgress | null, b: SavedProgress | null): SavedProgress | null {
  if (!a) {
    return b;
  }
  if (!b) {
    return a;
  }
  return b.updatedAt > a.updatedAt ? b : a;
}
