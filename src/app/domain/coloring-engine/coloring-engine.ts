import { normalizeHex, isHexColor } from '../color/color';
import { HexColor, RegionDefinition, RegionId } from '../models/artwork.model';

/** Color actual de cada región. Se trata como inmutable: cada cambio crea un mapa nuevo. */
export type ColorMap = ReadonlyMap<RegionId, HexColor>;

/** Cambio de color de una región. Contiene lo necesario para deshacerlo y rehacerlo. */
export interface FillDiff {
  readonly regionId: RegionId;
  readonly before: HexColor;
  readonly after: HexColor;
}

export interface ColoringChange {
  readonly colors: ColorMap;
  readonly diffs: readonly FillDiff[];
}

/** Forma persistible del progreso: solo las regiones cuyo color difiere del inicial. */
export type ProgressSnapshot = Readonly<Record<RegionId, HexColor>>;

export class UnknownRegionError extends Error {
  constructor(readonly regionId: RegionId) {
    super(`La región "${regionId}" no existe en esta ilustración`);
    this.name = 'UnknownRegionError';
  }
}

/**
 * Motor de coloreado: reglas puras sobre el color de las regiones.
 * No conoce el DOM, el SVG, la persistencia ni la UI.
 * Todas las operaciones devuelven estado nuevo en lugar de modificar el recibido.
 */
export class ColoringEngine {
  private readonly initial: ReadonlyMap<RegionId, HexColor>;

  constructor(regions: readonly RegionDefinition[]) {
    const initial = new Map<RegionId, HexColor>();
    for (const region of regions) {
      if (initial.has(region.id)) {
        throw new Error(`ID de región duplicado: "${region.id}"`);
      }
      initial.set(region.id, normalizeHex(region.initialColor));
    }
    this.initial = initial;
  }

  get regionCount(): number {
    return this.initial.size;
  }

  hasRegion(regionId: RegionId): boolean {
    return this.initial.has(regionId);
  }

  initialColorOf(regionId: RegionId): HexColor {
    const color = this.initial.get(regionId);
    if (color === undefined) {
      throw new UnknownRegionError(regionId);
    }
    return color;
  }

  /** Estado inicial: cada región con su color inicial. */
  initialColors(): ColorMap {
    return new Map(this.initial);
  }

  /**
   * Rellena una región con un color.
   * Devuelve `null` si no hay cambio (la región ya tenía ese color), para no ensuciar el historial.
   * @throws UnknownRegionError si la región no pertenece a la ilustración.
   */
  fill(colors: ColorMap, regionId: RegionId, color: HexColor): ColoringChange | null {
    if (!this.initial.has(regionId)) {
      throw new UnknownRegionError(regionId);
    }
    const after = normalizeHex(color);
    const before = colors.get(regionId) ?? this.initialColorOf(regionId);
    if (before === after) {
      return null;
    }
    const next = new Map(colors);
    next.set(regionId, after);
    return { colors: next, diffs: [{ regionId, before, after }] };
  }

  /** Devuelve todas las regiones a su color inicial. `null` si ya estaban así. */
  reset(colors: ColorMap): ColoringChange | null {
    const diffs: FillDiff[] = [];
    for (const [regionId, initialColor] of this.initial) {
      const current = colors.get(regionId) ?? initialColor;
      if (current !== initialColor) {
        diffs.push({ regionId, before: current, after: initialColor });
      }
    }
    if (diffs.length === 0) {
      return null;
    }
    return { colors: this.initialColors(), diffs };
  }

  /**
   * Aplica una lista de diffs hacia delante (rehacer) o hacia atrás (deshacer).
   */
  applyDiffs(colors: ColorMap, diffs: readonly FillDiff[], direction: 'forward' | 'backward'): ColorMap {
    const next = new Map(colors);
    for (const diff of diffs) {
      if (!this.initial.has(diff.regionId)) {
        throw new UnknownRegionError(diff.regionId);
      }
      next.set(diff.regionId, direction === 'forward' ? diff.after : diff.before);
    }
    return next;
  }

  /** Serializa el estado guardando solo las regiones modificadas. */
  snapshot(colors: ColorMap): ProgressSnapshot {
    const result: Record<RegionId, HexColor> = {};
    for (const [regionId, initialColor] of this.initial) {
      const current = colors.get(regionId);
      if (current !== undefined && current !== initialColor) {
        result[regionId] = current;
      }
    }
    return result;
  }

  /**
   * Reconstruye el estado a partir de un snapshot guardado.
   * Ignora regiones desconocidas y colores no válidos: un dato corrupto o de una versión
   * anterior de la ilustración no debe impedir abrirla.
   */
  restore(snapshot: unknown): ColorMap {
    const colors = new Map(this.initial);
    if (snapshot === null || typeof snapshot !== 'object') {
      return colors;
    }
    for (const [regionId, value] of Object.entries(snapshot as Record<string, unknown>)) {
      if (this.initial.has(regionId) && isHexColor(value)) {
        colors.set(regionId, normalizeHex(value));
      }
    }
    return colors;
  }

  /** Número de regiones con un color distinto del inicial. */
  coloredCount(colors: ColorMap): number {
    let count = 0;
    for (const [regionId, initialColor] of this.initial) {
      const current = colors.get(regionId);
      if (current !== undefined && current !== initialColor) {
        count++;
      }
    }
    return count;
  }
}
