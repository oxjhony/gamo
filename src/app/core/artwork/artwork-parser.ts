import { isHexColor, normalizeHex } from '../../domain/color/color';
import {
  ArtworkDefinition,
  ArtworkId,
  ArtworkPhoto,
  ColoringColor,
  ColoringPalette,
  LoadedArtwork,
  Point,
  RegionDefinition,
  ViewBox,
} from '../../domain/models/artwork.model';

export const REGION_ATTRIBUTE = 'data-region';

/** Formas válidas como región: cerradas y con relleno. */
const REGION_ELEMENTS = new Set(['path', 'rect', 'circle', 'ellipse', 'polygon']);

/** Elementos SVG permitidos. Cualquier otro se elimina al sanear. */
const ALLOWED_ELEMENTS = new Set([
  'svg',
  'g',
  'path',
  'rect',
  'circle',
  'ellipse',
  'polygon',
  'polyline',
  'line',
  'title',
  'desc',
  'defs',
  'lineargradient',
  'radialgradient',
  'stop',
  'clippath',
]);

/** Atributos permitidos. Quedan fuera los manejadores `on*`, `href` y `style`. */
const ALLOWED_ATTRIBUTES = new Set([
  'xmlns',
  'viewbox',
  'width',
  'height',
  'id',
  'class',
  'd',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'points',
  'fill',
  'fill-rule',
  'clip-rule',
  'stroke',
  'stroke-width',
  'stroke-linejoin',
  'stroke-linecap',
  'stroke-miterlimit',
  'stroke-dasharray',
  'opacity',
  'fill-opacity',
  'stroke-opacity',
  'transform',
  'pointer-events',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientunits',
  'gradienttransform',
  'clip-path',
  'preserveaspectratio',
  'vector-effect',
  REGION_ATTRIBUTE,
]);

export class ArtworkFormatError extends Error {
  constructor(
    readonly artworkId: ArtworkId,
    readonly problems: readonly string[],
  ) {
    super(`La ilustración "${artworkId}" no es válida:\n- ${problems.join('\n- ')}`);
    this.name = 'ArtworkFormatError';
  }
}

/**
 * Valida los metadatos y el SVG de una ilustración y devuelve el SVG saneado.
 * Reglas:
 * - El SVG tiene `viewBox` y no contiene elementos ni atributos fuera de la lista blanca.
 * - Cada región de los metadatos corresponde exactamente a una forma con el mismo `data-region`.
 * - El SVG no tiene regiones que falten en los metadatos.
 * - La paleta numerada no repite IDs, números ni colores.
 * - Cada región referencia un color existente y muestra el mismo número que ese color.
 * - Cada color de la paleta lo usa al menos una región.
 * - Las posiciones de etiqueta, si se indican, están dentro del viewBox.
 * - La foto, si se indica, es una imagen de la carpeta de la propia ilustración (nunca una URL externa).
 */
export function parseArtwork(artworkId: ArtworkId, rawMeta: unknown, rawSvg: string): LoadedArtwork {
  const problems: string[] = [];
  const meta = readMeta(artworkId, rawMeta, problems);

  const doc = new DOMParser().parseFromString(rawSvg, 'image/svg+xml');
  const root = doc.documentElement;
  if (doc.getElementsByTagName('parsererror').length > 0 || root.localName !== 'svg') {
    problems.push('El archivo no es un SVG bien formado');
    throw new ArtworkFormatError(artworkId, problems);
  }

  sanitize(root);

  const viewBox = parseViewBox(root.getAttribute('viewBox'));
  if (!viewBox) {
    problems.push('El SVG necesita un atributo viewBox válido');
  }

  const elementsById = new Map<string, Element[]>();
  for (const el of Array.from(root.querySelectorAll(`[${REGION_ATTRIBUTE}]`))) {
    const id = el.getAttribute(REGION_ATTRIBUTE) ?? '';
    const list = elementsById.get(id) ?? [];
    list.push(el);
    elementsById.set(id, list);
  }

  for (const region of meta.regions) {
    const matches = elementsById.get(region.id) ?? [];
    if (matches.length === 0) {
      problems.push(`La región "${region.id}" no existe en el SVG`);
    } else if (matches.length > 1) {
      problems.push(`La región "${region.id}" aparece ${matches.length} veces en el SVG`);
    } else if (!REGION_ELEMENTS.has(matches[0].localName)) {
      problems.push(`La región "${region.id}" es un <${matches[0].localName}>; debe ser una forma cerrada`);
    }
  }
  const declared = new Set(meta.regions.map((r) => r.id));
  for (const id of elementsById.keys()) {
    if (!declared.has(id)) {
      problems.push(`El SVG contiene la región "${id}", que no figura en los metadatos`);
    }
  }

  if (viewBox) {
    for (const region of meta.regions) {
      const p = region.labelPosition;
      if (
        p &&
        (p.x < viewBox.x || p.y < viewBox.y || p.x > viewBox.x + viewBox.width || p.y > viewBox.y + viewBox.height)
      ) {
        problems.push(`Región "${region.id}": la etiqueta (${p.x}, ${p.y}) queda fuera del viewBox`);
      }
    }
  }

  if (problems.length > 0 || !viewBox) {
    throw new ArtworkFormatError(artworkId, problems);
  }

  const definition: ArtworkDefinition = { ...meta, viewBox };
  return { definition, svgMarkup: new XMLSerializer().serializeToString(root) };
}

type MetaWithoutViewBox = Omit<ArtworkDefinition, 'viewBox'>;

function readMeta(artworkId: ArtworkId, raw: unknown, problems: string[]): MetaWithoutViewBox {
  if (raw === null || typeof raw !== 'object') {
    throw new ArtworkFormatError(artworkId, ['Los metadatos no son un objeto JSON']);
  }
  const data = raw as Record<string, unknown>;

  if (data['id'] !== artworkId) {
    problems.push(`El id de los metadatos ("${String(data['id'])}") no coincide con "${artworkId}"`);
  }
  const version = data['version'];
  if (!Number.isInteger(version) || (version as number) < 1) {
    problems.push('"version" debe ser un entero positivo');
  }
  const title = typeof data['title'] === 'string' ? data['title'] : '';
  if (!title) {
    problems.push('Falta "title"');
  }

  const photo = readPhoto(artworkId, data['photo'], problems);
  const palette = readPalette(artworkId, data['palette'], problems);
  const colorsById = new Map(palette.colors.map((c) => [c.id, c]));

  const regions: RegionDefinition[] = [];
  const seen = new Set<string>();
  const usedColors = new Set<string>();
  if (!Array.isArray(data['regions']) || data['regions'].length === 0) {
    problems.push('"regions" debe ser una lista no vacía');
  } else {
    data['regions'].forEach((value: unknown, index: number) => {
      const region = (value ?? {}) as Record<string, unknown>;
      const id = region['id'];
      if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
        problems.push(`Región #${index}: id no válido (${JSON.stringify(id)})`);
        return;
      }
      if (seen.has(id)) {
        problems.push(`Región "${id}" duplicada en los metadatos`);
        return;
      }
      seen.add(id);

      const name = region['name'];
      if (typeof name !== 'string' || name.trim() === '') {
        problems.push(`Región "${id}": falta "name" (texto accesible)`);
      }
      const initialColor = region['initialColor'];
      if (!isHexColor(initialColor)) {
        problems.push(`Región "${id}": "initialColor" no es un color válido`);
      }

      const number = region['number'];
      const colorId = region['colorId'];
      const color = typeof colorId === 'string' ? colorsById.get(colorId) : undefined;
      if (!Number.isInteger(number) || (number as number) < 1) {
        problems.push(`Región "${id}": "number" debe ser un entero positivo`);
      }
      if (!color) {
        problems.push(`Región "${id}": "colorId" (${JSON.stringify(colorId)}) no existe en la paleta`);
      } else {
        usedColors.add(color.id);
        if (color.number !== number) {
          problems.push(
            `Región "${id}": muestra el número ${String(number)} pero su color "${color.id}" tiene el número ${color.number}`,
          );
        }
      }

      const labelPosition = readPoint(region['labelPosition']);
      if (region['labelPosition'] !== undefined && !labelPosition) {
        problems.push(`Región "${id}": "labelPosition" debe ser { x, y } numéricos`);
      }
      const labelSize = region['labelSize'];
      if (labelSize !== undefined && !(typeof labelSize === 'number' && labelSize > 0)) {
        problems.push(`Región "${id}": "labelSize" debe ser un número positivo`);
      }

      regions.push({
        id,
        illustrationId: artworkId,
        name: typeof name === 'string' ? name.trim() : id,
        number: Number.isInteger(number) ? (number as number) : 0,
        colorId: typeof colorId === 'string' ? colorId : '',
        initialColor: isHexColor(initialColor) ? normalizeHex(initialColor) : '#ffffff',
        ...(labelPosition ? { labelPosition } : {}),
        ...(typeof labelSize === 'number' && labelSize > 0 ? { labelSize } : {}),
      });
    });
  }

  for (const color of palette.colors) {
    if (!usedColors.has(color.id) && regions.length > 0) {
      problems.push(`El color ${color.number} ("${color.id}") no lo usa ninguna región`);
    }
  }

  return {
    id: artworkId,
    version: Number.isInteger(version) ? (version as number) : 1,
    title,
    description: typeof data['description'] === 'string' ? data['description'] : '',
    ...(photo ? { photo } : {}),
    palette,
    regions,
  };
}

const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

const PHOTO_FILE_PATTERN = /^[a-z0-9][a-z0-9._-]*\.(png|jpe?g|webp)$/i;

/** Solo se aceptan imágenes empaquetadas en la carpeta de la ilustración: sin URLs, rutas absolutas ni `..`. */
function readPhoto(artworkId: ArtworkId, raw: unknown, problems: string[]): ArtworkPhoto | null {
  if (raw === undefined) {
    return null;
  }
  const src = raw !== null && typeof raw === 'object' ? (raw as Record<string, unknown>)['src'] : undefined;
  const prefix = `assets/artworks/${artworkId}/`;
  if (typeof src !== 'string' || !src.startsWith(prefix) || !PHOTO_FILE_PATTERN.test(src.slice(prefix.length))) {
    problems.push(`"photo.src" debe ser una imagen png, jpg o webp dentro de "${prefix}"`);
    return null;
  }
  return { src };
}

function readPalette(artworkId: ArtworkId, raw: unknown, problems: string[]): ColoringPalette {
  const data = (raw ?? {}) as Record<string, unknown>;
  const colors: ColoringColor[] = [];
  const ids = new Set<string>();
  const numbers = new Set<number>();
  const hexes = new Set<string>();

  if (!Array.isArray(data['colors']) || data['colors'].length === 0) {
    problems.push('"palette.colors" debe ser una lista no vacía');
  } else {
    data['colors'].forEach((value: unknown, index: number) => {
      const c = (value ?? {}) as Record<string, unknown>;
      const { id, number, name, hex } = c;
      if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
        problems.push(`Color #${index}: id no válido (${JSON.stringify(id)})`);
        return;
      }
      if (ids.has(id)) {
        problems.push(`Color "${id}" duplicado en la paleta`);
        return;
      }
      if (!Number.isInteger(number) || (number as number) < 1) {
        problems.push(`Color "${id}": "number" debe ser un entero positivo`);
        return;
      }
      if (numbers.has(number as number)) {
        problems.push(`El número ${String(number)} está asignado a más de un color`);
        return;
      }
      if (!isHexColor(hex)) {
        problems.push(`Color "${id}": "hex" no es un color válido`);
        return;
      }
      const normalized = normalizeHex(hex);
      if (hexes.has(normalized)) {
        problems.push(`El color ${normalized} está asignado a más de un número`);
        return;
      }
      ids.add(id);
      numbers.add(number as number);
      hexes.add(normalized);
      colors.push({
        id,
        number: number as number,
        hex: normalized,
        ...(typeof name === 'string' && name.trim() ? { name: name.trim() } : {}),
      });
    });
  }

  colors.sort((a, b) => a.number - b.number);
  return {
    id: typeof data['id'] === 'string' ? data['id'] : `${artworkId}-palette`,
    illustrationId: artworkId,
    colors,
  };
}

function readPoint(raw: unknown): Point | null {
  if (raw === null || typeof raw !== 'object') {
    return null;
  }
  const { x, y } = raw as Record<string, unknown>;
  return typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y) ? { x, y } : null;
}

function parseViewBox(value: string | null): ViewBox | null {
  if (!value) {
    return null;
  }
  const parts = value
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n)) || parts[2] <= 0 || parts[3] <= 0) {
    return null;
  }
  const [x, y, width, height] = parts;
  return { x, y, width, height };
}

/** Elimina en el sitio todo elemento y atributo fuera de las listas blancas. */
function sanitize(root: Element): void {
  const toRemove: Element[] = [];
  const walk = (el: Element): void => {
    if (!ALLOWED_ELEMENTS.has(el.localName.toLowerCase())) {
      toRemove.push(el);
      return;
    }
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (!ALLOWED_ATTRIBUTES.has(name) && !name.startsWith('xmlns')) {
        el.removeAttribute(attr.name);
      } else if (/url\(\s*['"]?(?!#)/i.test(attr.value)) {
        // Solo se permiten referencias internas url(#id).
        el.removeAttribute(attr.name);
      }
    }
    for (const child of Array.from(el.children)) {
      walk(child);
    }
  };
  walk(root);
  toRemove.forEach((el) => el.remove());
}
