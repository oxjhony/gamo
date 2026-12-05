import { Injectable, inject, signal } from '@angular/core';
import { ArtworkId } from '../../domain/models/artwork.model';
import { SavedProgress } from '../../domain/ports/progress.repository';
import { PROGRESS_REPOSITORY } from './persistence.tokens';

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
 */
@Injectable({ providedIn: 'root' })
export class ColoringPersistenceService {
  private readonly repository = inject(PROGRESS_REPOSITORY);

  readonly status = signal<SaveStatus>('idle');
  readonly lastError = signal<string | null>(null);

  private pending: SavedProgress | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inFlight: Promise<void> | null = null;

  load(artworkId: ArtworkId): Promise<SavedProgress | null> {
    return this.repository.load(artworkId);
  }

  listAll(): Promise<readonly SavedProgress[]> {
    return this.repository.listAll();
  }

  schedule(progress: SavedProgress): void {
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

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
