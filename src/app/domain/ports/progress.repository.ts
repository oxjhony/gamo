import { ProgressSnapshot } from '../coloring-engine/coloring-engine';
import { ArtworkId, HexColor } from '../models/artwork.model';

/** Progreso guardado de una ilustración. */
export interface SavedProgress {
  readonly artworkId: ArtworkId;
  readonly artworkVersion: number;
  /** Solo las regiones cuyo color difiere del inicial. */
  readonly fills: ProgressSnapshot;
  readonly coloredRegions: number;
  readonly totalRegions: number;
  /** Epoch en ms. */
  readonly updatedAt: number;
}

export interface ProgressRepository {
  load(artworkId: ArtworkId): Promise<SavedProgress | null>;
  /** Inserta o reemplaza el progreso de la ilustración de forma atómica. */
  save(progress: SavedProgress): Promise<void>;
  remove(artworkId: ArtworkId): Promise<void>;
  listAll(): Promise<readonly SavedProgress[]>;
}

/** Colores que el usuario añadió a la paleta. Son globales, no de una ilustración. */
export interface PaletteRepository {
  listCustomColors(): Promise<readonly HexColor[]>;
  addCustomColor(color: HexColor): Promise<void>;
}
