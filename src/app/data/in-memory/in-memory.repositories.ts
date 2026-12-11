import { ArtworkId } from '../../domain/models/artwork.model';
import { ProgressRepository, SavedProgress } from '../../domain/ports/progress.repository';
import { ProgressJournal } from '../../domain/ports/progress-journal.port';
import { SettingsRepository } from '../../domain/ports/settings.repository';

/** Implementación en memoria para pruebas. Copia los datos para imitar la serialización real. */
export class InMemoryProgressRepository implements ProgressRepository {
  readonly store = new Map<ArtworkId, SavedProgress>();
  saveCount = 0;

  async load(artworkId: ArtworkId): Promise<SavedProgress | null> {
    const item = this.store.get(artworkId);
    return item ? structuredClone(item) : null;
  }

  async save(progress: SavedProgress): Promise<void> {
    this.saveCount++;
    this.store.set(progress.artworkId, structuredClone(progress));
  }

  async remove(artworkId: ArtworkId): Promise<void> {
    this.store.delete(artworkId);
  }

  async listAll(): Promise<readonly SavedProgress[]> {
    return [...this.store.values()].map((p) => structuredClone(p));
  }
}

/** Diario en memoria: para pruebas y como valor por defecto. */
export class InMemoryProgressJournal implements ProgressJournal {
  readonly entries = new Map<ArtworkId, SavedProgress>();

  write(progress: SavedProgress): void {
    this.entries.set(progress.artworkId, structuredClone(progress));
  }

  readAll(): SavedProgress[] {
    return [...this.entries.values()].map((p) => structuredClone(p));
  }

  clear(artworkId: ArtworkId, upTo: number): void {
    const entry = this.entries.get(artworkId);
    if (entry && entry.updatedAt <= upTo) {
      this.entries.delete(artworkId);
    }
  }
}

/** Ajustes en memoria: para pruebas y como valor por defecto si no se configura otro almacén. */
export class InMemorySettingsRepository implements SettingsRepository {
  readonly store = new Map<string, string>();

  async loadAll(): Promise<Readonly<Record<string, string>>> {
    return Object.fromEntries(this.store);
  }

  async save(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }
}
