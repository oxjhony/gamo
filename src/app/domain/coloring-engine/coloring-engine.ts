import {
  ColorId,
  ColoringColor,
  ColoringPalette,
  ColoringRegion,
  HexColor,
  RegionDefinition,
  RegionId,
} from '../models/artwork.model';

/** Regiones completadas. Se trata como inmutable: cada cambio crea un conjunto nuevo. */
export type CompletionState = ReadonlySet<RegionId>;

/** Cambio del estado de completado de una región. Contiene lo necesario para deshacerlo y rehacerlo. */
export interface CompletionDiff {
  readonly regionId: RegionId;
  readonly before: boolean;
  readonly after: boolean;
}

export interface ColoringChange {
  readonly state: CompletionState;
  readonly diffs: readonly CompletionDiff[];
}

export type FillRejection =
  /** El color elegido no corresponde al número de la región. */
  | 'wrong-color'
  /** La región ya estaba completada: no se vuelve a contar. */
  | 'already-completed'
  | 'unknown-region'
  | 'unknown-color';

export type FillResult =
  | { readonly ok: true; readonly change: ColoringChange }
  | { readonly ok: false; readonly reason: FillRejection; readonly required?: ColoringColor };

/** Forma persistible del progreso: IDs de las regiones completadas. */
export type ProgressSnapshot = readonly RegionId[];

/** Avance de un número/color de la paleta. */
export interface ColorProgress {
  readonly color: ColoringColor;
  readonly total: number;
  readonly remaining: number;
  readonly isCompleted: boolean;
}

export class UnknownRegionError extends Error {
  constructor(readonly regionId: RegionId) {
    super(`La región "${regionId}" no existe en esta ilustración`);
    this.name = 'UnknownRegionError';
  }
}

/**
 * Motor de coloreado por números: reglas puras sobre qué región se completa con qué color.
 * No conoce el DOM, el SVG, la persistencia ni la UI.
 *
 * Regla central: una región solo se rellena con el color de la paleta asociado a su número.
 * Un color incorrecto no modifica la región ni cuenta para el progreso.
 * Todas las operaciones devuelven estado nuevo en lugar de modificar el recibido.
 */
export class ColoringEngine {
  private readonly regions: ReadonlyMap<RegionId, RegionDefinition>;
  private readonly colors: ReadonlyMap<ColorId, ColoringColor>;
  private readonly regionsByColor: ReadonlyMap<ColorId, readonly RegionId[]>;

  constructor(
    readonly palette: ColoringPalette,
    regions: readonly RegionDefinition[],
  ) {
    const colors = new Map<ColorId, ColoringColor>();
    const numbers = new Set<number>();
    for (const color of palette.colors) {
      if (colors.has(color.id)) {
        throw new Error(`ID de color duplicado en la paleta: "${color.id}"`);
      }
      if (numbers.has(color.number)) {
        throw new Error(`Número duplicado en la paleta: ${color.number}`);
      }
      colors.set(color.id, color);
      numbers.add(color.number);
    }

    const byId = new Map<RegionId, RegionDefinition>();
    const byColor = new Map<ColorId, RegionId[]>();
    for (const region of regions) {
      if (byId.has(region.id)) {
        throw new Error(`ID de región duplicado: "${region.id}"`);
      }
      const color = colors.get(region.colorId);
      if (!color) {
        throw new Error(`La región "${region.id}" usa el color inexistente "${region.colorId}"`);
      }
      if (color.number !== region.number) {
        throw new Error(
          `La región "${region.id}" muestra el número ${region.number} pero su color "${color.id}" es el ${color.number}`,
        );
      }
      byId.set(region.id, region);
      const list = byColor.get(region.colorId) ?? [];
      list.push(region.id);
      byColor.set(region.colorId, list);
    }

    this.colors = colors;
    this.regions = byId;
    this.regionsByColor = byColor;
  }

  get regionCount(): number {
    return this.regions.size;
  }

  hasRegion(regionId: RegionId): boolean {
    return this.regions.has(regionId);
  }

  region(regionId: RegionId): RegionDefinition {
    const region = this.regions.get(regionId);
    if (!region) {
      throw new UnknownRegionError(regionId);
    }
    return region;
  }

  color(colorId: ColorId): ColoringColor | undefined {
    return this.colors.get(colorId);
  }

  /** Número/color que necesita una región. */
  requiredColor(regionId: RegionId): ColoringColor {
    return this.colors.get(this.region(regionId).colorId) as ColoringColor;
  }

  initialState(): CompletionState {
    return new Set();
  }

  isCompleted(state: CompletionState, regionId: RegionId): boolean {
    return state.has(regionId);
  }

  /** Color visible de la región: el de su número si está completada, el inicial si no. */
  currentColor(state: CompletionState, regionId: RegionId): HexColor {
    const region = this.region(regionId);
    return state.has(regionId) ? this.requiredColor(regionId).hex : region.initialColor;
  }

  /**
   * Intenta rellenar una región con un color de la paleta.
   * Solo se aplica si el color corresponde al número de la región.
   */
  fill(state: CompletionState, regionId: RegionId, colorId: ColorId): FillResult {
    const region = this.regions.get(regionId);
    if (!region) {
      return { ok: false, reason: 'unknown-region' };
    }
    if (!this.colors.has(colorId)) {
      return { ok: false, reason: 'unknown-color' };
    }
    const required = this.requiredColor(regionId);
    if (state.has(regionId)) {
      return { ok: false, reason: 'already-completed', required };
    }
    if (region.colorId !== colorId) {
      return { ok: false, reason: 'wrong-color', required };
    }
    const next = new Set(state);
    next.add(regionId);
    return { ok: true, change: { state: next, diffs: [{ regionId, before: false, after: true }] } };
  }

  /** Devuelve una región completada a su estado inicial. `null` si no estaba completada. */
  clear(state: CompletionState, regionId: RegionId): ColoringChange | null {
    if (!this.regions.has(regionId)) {
      throw new UnknownRegionError(regionId);
    }
    if (!state.has(regionId)) {
      return null;
    }
    const next = new Set(state);
    next.delete(regionId);
    return { state: next, diffs: [{ regionId, before: true, after: false }] };
  }

  /** Devuelve todas las regiones a su estado inicial. `null` si no había nada completado. */
  reset(state: CompletionState): ColoringChange | null {
    const diffs: CompletionDiff[] = [];
    for (const regionId of this.regions.keys()) {
      if (state.has(regionId)) {
        diffs.push({ regionId, before: true, after: false });
      }
    }
    return diffs.length === 0 ? null : { state: new Set(), diffs };
  }

  /** Aplica diffs hacia delante (rehacer) o hacia atrás (deshacer). */
  applyDiffs(state: CompletionState, diffs: readonly CompletionDiff[], direction: 'forward' | 'backward'): CompletionState {
    const next = new Set(state);
    for (const diff of diffs) {
      if (!this.regions.has(diff.regionId)) {
        throw new UnknownRegionError(diff.regionId);
      }
      const completed = direction === 'forward' ? diff.after : diff.before;
      if (completed) {
        next.add(diff.regionId);
      } else {
        next.delete(diff.regionId);
      }
    }
    return next;
  }

  /** Serializa el progreso: lista ordenada de regiones completadas. */
  snapshot(state: CompletionState): ProgressSnapshot {
    return [...this.regions.keys()].filter((id) => state.has(id));
  }

  /**
   * Reconstruye el estado desde un snapshot guardado.
   * Ignora datos corruptos y regiones que ya no existen, para que nunca impidan abrir la ilustración.
   */
  restore(snapshot: unknown): CompletionState {
    const state = new Set<RegionId>();
    if (!Array.isArray(snapshot)) {
      return state;
    }
    for (const id of snapshot) {
      if (typeof id === 'string' && this.regions.has(id)) {
        state.add(id);
      }
    }
    return state;
  }

  completedCount(state: CompletionState): number {
    let count = 0;
    for (const id of this.regions.keys()) {
      if (state.has(id)) {
        count++;
      }
    }
    return count;
  }

  /** Progreso total entre 0 y 1. */
  progress(state: CompletionState): number {
    return this.regions.size === 0 ? 1 : this.completedCount(state) / this.regions.size;
  }

  isComplete(state: CompletionState): boolean {
    return this.completedCount(state) === this.regions.size;
  }

  /** Regiones del color indicado que siguen sin completar. */
  pendingRegionsFor(state: CompletionState, colorId: ColorId): RegionId[] {
    return (this.regionsByColor.get(colorId) ?? []).filter((id) => !state.has(id));
  }

  /** Avance por número/color, en el orden de la paleta. */
  colorProgress(state: CompletionState): ColorProgress[] {
    return this.palette.colors.map((color) => {
      const ids = this.regionsByColor.get(color.id) ?? [];
      const remaining = ids.filter((id) => !state.has(id)).length;
      return { color, total: ids.length, remaining, isCompleted: remaining === 0 };
    });
  }

  /** Estado completo de cada región, en orden de dibujo. */
  regionStates(state: CompletionState): ColoringRegion[] {
    return [...this.regions.values()].map((r) => ({
      ...r,
      isCompleted: state.has(r.id),
      currentColor: this.currentColor(state, r.id),
    }));
  }
}
