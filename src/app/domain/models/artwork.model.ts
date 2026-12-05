/**
 * Modelos de ilustraciones y regiones.
 * TypeScript puro: este archivo no puede importar Angular, Ionic, Capacitor ni el DOM.
 */

export type ArtworkId = string;
export type RegionId = string;

/** Color en formato hexadecimal normalizado: `#rrggbb` en minúsculas. */
export type HexColor = `#${string}`;

export interface ViewBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Región coloreable de una ilustración (una forma SVG cerrada). */
export interface RegionDefinition {
  /** ID único dentro de la ilustración. Coincide con el atributo `data-region` del SVG. */
  readonly id: RegionId;
  /** Ilustración a la que pertenece la región. */
  readonly artworkId: ArtworkId;
  /** Nombre legible, usado como etiqueta accesible (p. ej. "Oreja izquierda"). */
  readonly name: string;
  /** Color con el que empieza la región y al que vuelve al restablecer. */
  readonly initialColor: HexColor;
}

/** Estado de una región durante una sesión: su definición más el color actual. */
export interface RegionState extends RegionDefinition {
  readonly currentColor: HexColor;
}

export interface ArtworkDefinition {
  readonly id: ArtworkId;
  /** Se incrementa cuando cambian las regiones del SVG. */
  readonly version: number;
  readonly title: string;
  readonly description: string;
  readonly viewBox: ViewBox;
  /** Colores sugeridos para esta ilustración. */
  readonly palette: readonly HexColor[];
  /** Regiones en orden de dibujo (de atrás hacia delante). */
  readonly regions: readonly RegionDefinition[];
}

/** Ilustración lista para pintar: definición validada + SVG saneado. */
export interface LoadedArtwork {
  readonly definition: ArtworkDefinition;
  readonly svgMarkup: string;
}

/** Entrada ligera del catálogo. No incluye las regiones. */
export interface ArtworkSummary {
  readonly id: ArtworkId;
  readonly title: string;
  readonly thumbnailUrl: string;
}
