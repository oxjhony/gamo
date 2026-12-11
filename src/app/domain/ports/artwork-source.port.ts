import { ArtworkId, Category, CategoryId } from '../models/artwork.model';

/** Entrada del índice de ilustraciones (catalog.json). */
export interface ArtworkCatalogEntry {
  readonly id: ArtworkId;
  readonly title: string;
  /** URL del SVG. */
  readonly svg: string;
  /** URL de los metadatos (meta.json). */
  readonly meta: string;
  /** URL de la miniatura. Si falta, se usa el SVG. */
  readonly thumbnail?: string;
  /** Categoría a la que pertenece. */
  readonly category: CategoryId;
  /** Aparece en "Destacadas". */
  readonly featured?: boolean;
}

/** Índice completo leído de catalog.json. */
export interface ArtworkCatalogIndex {
  readonly categories: readonly Category[];
  readonly entries: readonly ArtworkCatalogEntry[];
}

/**
 * Origen de los archivos de las ilustraciones.
 * La implementación actual lee de los assets empaquetados; en el futuro podrá leer
 * packs descargados sin cambiar a quien lo usa.
 */
export interface ArtworkSource {
  loadCatalog(): Promise<ArtworkCatalogIndex>;
  /** Metadatos sin validar: quien los recibe los valida. */
  loadMeta(entry: ArtworkCatalogEntry): Promise<unknown>;
  loadSvg(entry: ArtworkCatalogEntry): Promise<string>;
}
