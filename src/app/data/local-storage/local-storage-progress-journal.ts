import { Injectable } from '@angular/core';
import { ArtworkId } from '../../domain/models/artwork.model';
import { ProgressJournal } from '../../domain/ports/progress-journal.port';
import { SavedProgress } from '../../domain/ports/progress.repository';

const KEY = 'gamicolor.progress-journal.v1';

/**
 * Diario del progreso en localStorage: API síncrona, así que la escritura termina antes de que
 * el sistema cierre la página o la WebView. Solo guarda el último estado de cada ilustración
 * sin confirmar (unos cientos de bytes), y se vacía en cuanto SQLite confirma la escritura.
 */
@Injectable({ providedIn: 'root' })
export class LocalStorageProgressJournal implements ProgressJournal {
  write(progress: SavedProgress): void {
    const all = this.readMap();
    all[progress.artworkId] = progress;
    this.writeMap(all);
  }

  readAll(): SavedProgress[] {
    return Object.values(this.readMap());
  }

  clear(artworkId: ArtworkId, upTo: number): void {
    const all = this.readMap();
    const entry = all[artworkId];
    if (entry && entry.updatedAt <= upTo) {
      delete all[artworkId];
      this.writeMap(all);
    }
  }

  private readMap(): Record<ArtworkId, SavedProgress> {
    try {
      const parsed: unknown = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}');
      const out: Record<ArtworkId, SavedProgress> = {};
      if (parsed && typeof parsed === 'object') {
        for (const [id, value] of Object.entries(parsed)) {
          if (isSavedProgress(value) && value.artworkId === id) {
            out[id] = value;
          }
        }
      }
      return out;
    } catch {
      return {}; // Diario dañado o almacenamiento no disponible: se ignora.
    }
  }

  private writeMap(all: Record<ArtworkId, SavedProgress>): void {
    try {
      if (Object.keys(all).length === 0) {
        globalThis.localStorage?.removeItem(KEY);
      } else {
        globalThis.localStorage?.setItem(KEY, JSON.stringify(all));
      }
    } catch (error) {
      // Sin espacio o almacenamiento bloqueado: el guardado normal en SQLite sigue funcionando.
      console.warn('[journal] No se pudo escribir el diario de progreso', error);
    }
  }
}

function isSavedProgress(value: unknown): value is SavedProgress {
  const p = value as SavedProgress;
  return (
    !!p &&
    typeof p.artworkId === 'string' &&
    typeof p.artworkVersion === 'number' &&
    Array.isArray(p.completedRegions) &&
    p.completedRegions.every((id) => typeof id === 'string') &&
    (p.selectedColorId === null || typeof p.selectedColorId === 'string') &&
    typeof p.completedCount === 'number' &&
    typeof p.totalRegions === 'number' &&
    typeof p.updatedAt === 'number'
  );
}
