import { isHexColor, normalizeHex } from '../../domain/color/color';
import {
  ArtworkDefinition,
  ArtworkId,
  HexColor,
  LoadedArtwork,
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

  const palette: HexColor[] = [];
  if (Array.isArray(data['palette'])) {
    for (const color of data['palette']) {
      if (isHexColor(color)) {
        const normalized = normalizeHex(color);
        if (!palette.includes(normalized)) {
          palette.push(normalized);
        }
      } else {
        problems.push(`Color de paleta no válido: ${JSON.stringify(color)}`);
      }
    }
  }
  if (palette.length === 0) {
    problems.push('La paleta debe tener al menos un color');
  }

  const regions: RegionDefinition[] = [];
  const seen = new Set<string>();
  if (!Array.isArray(data['regions']) || data['regions'].length === 0) {
    problems.push('"regions" debe ser una lista no vacía');
  } else {
    data['regions'].forEach((value: unknown, index: number) => {
      const region = (value ?? {}) as Record<string, unknown>;
      const id = region['id'];
      const name = region['name'];
      const initialColor = region['initialColor'];
      if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(id)) {
        problems.push(`Región #${index}: id no válido (${JSON.stringify(id)})`);
        return;
      }
      if (seen.has(id)) {
        problems.push(`Región "${id}" duplicada en los metadatos`);
        return;
      }
      seen.add(id);
      if (typeof name !== 'string' || name.trim() === '') {
        problems.push(`Región "${id}": falta "name" (texto accesible)`);
      }
      if (!isHexColor(initialColor)) {
        problems.push(`Región "${id}": "initialColor" no es un color válido`);
      }
      regions.push({
        id,
        artworkId,
        name: typeof name === 'string' ? name.trim() : id,
        initialColor: isHexColor(initialColor) ? normalizeHex(initialColor) : '#ffffff',
      });
    });
  }

  return {
    id: artworkId,
    version: Number.isInteger(version) ? (version as number) : 1,
    title,
    description: typeof data['description'] === 'string' ? data['description'] : '',
    palette,
    regions,
  };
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
