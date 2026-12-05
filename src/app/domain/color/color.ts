import { HexColor } from '../models/artwork.model';

const HEX_PATTERN = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Indica si el valor es un color hexadecimal válido (`#rgb` o `#rrggbb`). */
export function isHexColor(value: unknown): value is HexColor {
  return typeof value === 'string' && HEX_PATTERN.test(value.trim());
}

/**
 * Normaliza un color a `#rrggbb` en minúsculas.
 * Así dos formas de escribir el mismo color se comparan como iguales.
 * @throws Error si el valor no es un color hexadecimal válido.
 */
export function normalizeHex(value: string): HexColor {
  const trimmed = value.trim();
  if (!HEX_PATTERN.test(trimmed)) {
    throw new Error(`Color no válido: "${value}"`);
  }
  let hex = trimmed.slice(1).toLowerCase();
  if (hex.length === 3) {
    hex = hex
      .split('')
      .map((c) => c + c)
      .join('');
  }
  return `#${hex}`;
}

/** Luminancia relativa (WCAG) de un color normalizado. */
export function relativeLuminance(color: HexColor): number {
  const hex = normalizeHex(color).slice(1);
  const channels = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Color de tinta (negro o blanco) legible sobre el color dado. */
export function contrastingInk(color: HexColor): HexColor {
  return relativeLuminance(color) > 0.4 ? '#1f1f1f' : '#ffffff';
}
