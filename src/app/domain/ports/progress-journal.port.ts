import { ArtworkId } from '../models/artwork.model';
import { SavedProgress } from './progress.repository';

/**
 * Diario de escritura anticipada del progreso (write-ahead journal).
 *
 * El guardado en la base de datos es asíncrono y agrupa cambios (debounce). Si la app se cierra
 * de golpe en ese intervalo, el último cambio se perdería. El diario se escribe de forma
 * **síncrona** en cada cambio, así sobrevive al cierre; al volver a abrir, lo que el diario tenga
 * más reciente que la base de datos se recupera.
 */
export interface ProgressJournal {
  /** Anota el último estado de una ilustración. Síncrono. Nunca lanza errores. */
  write(progress: SavedProgress): void;
  /** Entradas pendientes de confirmar en la base de datos. */
  readAll(): SavedProgress[];
  /** Borra la entrada de la ilustración si no es más nueva que `upTo` (ya está en la base de datos). */
  clear(artworkId: ArtworkId, upTo: number): void;
}
