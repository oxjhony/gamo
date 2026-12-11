/**
 * Modelos de ilustraciones, regiones y paletas numeradas.
 * TypeScript puro: este archivo no puede importar Angular, Ionic, Capacitor ni el DOM.
 */

export type ArtworkId = string;
export type RegionId = string;
export type ColorId = string;
export type CategoryId = string;

/** Color en formato hexadecimal normalizado: `#rrggbb` en minúsculas. */
export type HexColor = `#${string}`;

export interface ViewBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Color de la paleta numerada de una ilustración. */
export interface ColoringColor {
  readonly id: ColorId;
  /** Número que ve el usuario en la paleta y en las regiones. Único en la paleta. */
  readonly number: number;
  readonly name?: string;
  readonly hex: HexColor;
}

/** Paleta numerada propia de cada ilustración, definida en sus metadatos. */
export interface ColoringPalette {
  readonly id: string;
  readonly illustrationId: ArtworkId;
  /** Ordenada por número. */
  readonly colors: readonly ColoringColor[];
}

/** Datos fijos de una región coloreable (una forma SVG cerrada). */
export interface RegionDefinition {
  /** ID único dentro de la ilustración. Coincide con el atributo `data-region` del SVG. */
  readonly id: RegionId;
  /** Ilustración a la que pertenece la región. */
  readonly illustrationId: ArtworkId;
  /** Nombre legible, usado como etiqueta accesible (p. ej. "Oreja izquierda"). */
  readonly name: string;
  /** Número visible de coloreado. Siempre igual al número de `colorId` en la paleta. */
  readonly number: number;
  /** Color de la paleta que completa la región. Se guarda explícitamente: nunca se infiere del color visual. */
  readonly colorId: ColorId;
  /** Color de la región sin completar. */
  readonly initialColor: HexColor;
  /** Posición de la etiqueta numérica en coordenadas del viewBox. Si falta, se calcula dentro de la región. */
  readonly labelPosition?: Point;
  /** Tamaño de la etiqueta en unidades del viewBox. Si falta, se calcula a partir del tamaño de la región. */
  readonly labelSize?: number;
}

/** Estado de una región durante una partida. */
export interface ColoringRegion extends RegionDefinition {
  readonly currentColor: HexColor;
  readonly isCompleted: boolean;
}

/**
 * Foto de una ilustración de tipo "revelar la imagen".
 * Al empezar se muestra desteñida; cada región completada deja ver la foto a color recortada con su forma.
 * Requisito: las regiones no se solapan (cada punto pertenece a una sola) y no tienen `transform` heredados.
 */
export interface ArtworkPhoto {
  /** Ruta relativa dentro de la carpeta de la ilustración: `assets/artworks/<id>/<archivo>.png|jpg|webp`. */
  readonly src: string;
}

export interface ArtworkDefinition {
  readonly id: ArtworkId;
  /** Se incrementa cuando cambian las regiones o la paleta. */
  readonly version: number;
  readonly title: string;
  readonly description: string;
  readonly viewBox: ViewBox;
  /** Si existe, la ilustración revela esta foto en lugar de rellenar con colores planos. */
  readonly photo?: ArtworkPhoto;
  readonly palette: ColoringPalette;
  /** Regiones en orden de dibujo (de atrás hacia delante). */
  readonly regions: readonly RegionDefinition[];
}

/** Ilustración lista para pintar: definición validada + SVG saneado. */
export interface LoadedArtwork {
  readonly definition: ArtworkDefinition;
  readonly svgMarkup: string;
}

/** Categoría del catálogo (Animales, Paisajes…). Se define en catalog.json. */
export interface Category {
  readonly id: CategoryId;
  readonly title: string;
  readonly description?: string;
}

/** Entrada ligera del catálogo. No incluye las regiones. */
export interface ArtworkSummary {
  readonly id: ArtworkId;
  readonly title: string;
  readonly thumbnailUrl: string;
  readonly categoryId: CategoryId;
  /** Se muestra en la sección de destacadas de la pantalla de inicio. */
  readonly featured: boolean;
}

/** Catálogo completo: categorías e ilustraciones en el orden en que se publican. */
export interface ArtworkCatalog {
  readonly categories: readonly Category[];
  readonly artworks: readonly ArtworkSummary[];
}
