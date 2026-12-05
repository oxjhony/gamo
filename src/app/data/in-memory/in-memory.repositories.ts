import { normalizeHex } from '../../domain/color/color';
import { ArtworkId, HexColor } from '../../domain/models/artwork.model';
import { PaletteRepository, ProgressRepository, SavedProgress } from '../../domain/ports/progress.repository';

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

export class InMemoryPaletteRepository implements PaletteRepository {
  readonly colors: HexColor[] = [];

  async listCustomColors(): Promise<readonly HexColor[]> {
    return [...this.colors];
  }

  async addCustomColor(color: HexColor): Promise<void> {
    const normalized = normalizeHex(color);
    if (!this.colors.includes(normalized)) {
      this.colors.push(normalized);
    }
  }
}
