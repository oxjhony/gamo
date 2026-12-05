import { ProgressSnapshot } from '../coloring-engine/coloring-engine';
import { ArtworkId, ColorId } from '../models/artwork.model';

/** Progreso guardado de una ilustración. */
export interface SavedProgress {
  readonly artworkId: ArtworkId;
  readonly artworkVersion: number;
  /** IDs de las regiones completadas correctamente. */
  readonly completedRegions: ProgressSnapshot;
  /** Último número/color seleccionado en la paleta, para recuperarlo al reabrir. */
  readonly selectedColorId: ColorId | null;
  readonly completedCount: number;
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
