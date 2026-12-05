import { Viewport } from './viewport';

/** Muestra de un puntero en coordenadas de pantalla relativas al contenedor. */
export interface PointerSample {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  /** Marca de tiempo en ms. */
  readonly time: number;
}

export type GestureResult =
  | { readonly type: 'none' }
  | { readonly type: 'viewport' }
  | { readonly type: 'tap'; readonly pointerId: number; readonly x: number; readonly y: number };

export interface GestureOptions {
  /** Distancia máxima (px) que puede moverse un dedo para que siga contando como toque. */
  readonly tapSlop: number;
  /** Duración máxima (ms) de un toque. */
  readonly tapMaxDuration: number;
}

export const DEFAULT_GESTURE_OPTIONS: GestureOptions = { tapSlop: 10, tapMaxDuration: 600 };

type Mode = 'idle' | 'pending' | 'pan' | 'pinch';

const NONE: GestureResult = { type: 'none' };
const VIEWPORT: GestureResult = { type: 'viewport' };

/**
 * Convierte eventos de puntero en toques, desplazamiento o zoom. TypeScript puro.
 *
 * Reglas para evitar conflictos entre gestos y coloreado:
 * - Un toque se emite solo al levantar el dedo, si fue el único dedo de todo el gesto,
 *   no se movió más de `tapSlop` y duró menos de `tapMaxDuration`.
 * - Si aparece un segundo dedo, el gesto pasa a zoom y ya no puede producir ningún toque,
 *   ni siquiera cuando se levanta uno de los dedos.
 * - Si el dedo se mueve más de `tapSlop`, el gesto pasa a desplazamiento.
 */
export class GestureInterpreter {
  private readonly pointers = new Map<number, PointerSample>();
  private mode: Mode = 'idle';
  private tapStart: PointerSample | null = null;
  private pinchCentroid = { x: 0, y: 0 };
  private pinchDistance = 0;

  constructor(
    private readonly viewport: Viewport,
    private readonly options: GestureOptions = DEFAULT_GESTURE_OPTIONS,
  ) {}

  get activePointers(): number {
    return this.pointers.size;
  }

  get isGesturing(): boolean {
    return this.mode === 'pan' || this.mode === 'pinch';
  }

  down(sample: PointerSample): GestureResult {
    this.pointers.set(sample.id, sample);
    if (this.pointers.size === 1) {
      this.mode = 'pending';
      this.tapStart = sample;
    } else {
      this.mode = 'pinch';
      this.tapStart = null;
      this.capturePinchBaseline();
    }
    return NONE;
  }

  move(sample: PointerSample): GestureResult {
    const previous = this.pointers.get(sample.id);
    if (!previous) {
      return NONE;
    }
    this.pointers.set(sample.id, sample);

    switch (this.mode) {
      case 'pending': {
        const start = this.tapStart;
        if (!start || distance(start, sample) <= this.options.tapSlop) {
          return NONE;
        }
        // Supera la tolerancia: se convierte en desplazamiento, sin saltos.
        this.mode = 'pan';
        this.tapStart = null;
        return this.viewport.panBy(sample.x - start.x, sample.y - start.y) ? VIEWPORT : NONE;
      }
      case 'pan':
        return this.viewport.panBy(sample.x - previous.x, sample.y - previous.y) ? VIEWPORT : NONE;
      case 'pinch':
        return this.updatePinch() ? VIEWPORT : NONE;
      default:
        return NONE;
    }
  }

  up(sample: PointerSample): GestureResult {
    if (!this.pointers.has(sample.id)) {
      return NONE;
    }
    this.pointers.delete(sample.id);

    let result: GestureResult = NONE;
    const start = this.tapStart;
    if (
      this.mode === 'pending' &&
      start !== null &&
      start.id === sample.id &&
      sample.time - start.time <= this.options.tapMaxDuration &&
      distance(start, sample) <= this.options.tapSlop
    ) {
      result = { type: 'tap', pointerId: sample.id, x: start.x, y: start.y };
    }
    this.afterPointerRemoved();
    return result;
  }

  /** El sistema canceló el puntero (p. ej. gesto del sistema operativo). Nunca produce un toque. */
  cancel(pointerId: number): void {
    if (this.pointers.delete(pointerId)) {
      this.afterPointerRemoved();
    }
  }

  reset(): void {
    this.pointers.clear();
    this.mode = 'idle';
    this.tapStart = null;
  }

  private afterPointerRemoved(): void {
    if (this.pointers.size === 0) {
      this.mode = 'idle';
      this.tapStart = null;
    } else if (this.pointers.size === 1) {
      // Al soltar un dedo del zoom, el otro sigue desplazando; nunca vuelve a ser toque.
      this.mode = 'pan';
      this.tapStart = null;
    } else {
      this.capturePinchBaseline();
    }
  }

  private capturePinchBaseline(): void {
    const [a, b] = this.firstTwo();
    this.pinchCentroid = midpoint(a, b);
    this.pinchDistance = distance(a, b);
  }

  private updatePinch(): boolean {
    const [a, b] = this.firstTwo();
    const centroid = midpoint(a, b);
    const dist = distance(a, b);
    let changed = false;
    if (this.pinchDistance > 0 && dist > 0) {
      changed = this.viewport.zoomAt(dist / this.pinchDistance, this.pinchCentroid.x, this.pinchCentroid.y);
    }
    changed = this.viewport.panBy(centroid.x - this.pinchCentroid.x, centroid.y - this.pinchCentroid.y) || changed;
    this.pinchCentroid = centroid;
    this.pinchDistance = dist;
    return changed;
  }

  private firstTwo(): [PointerSample, PointerSample] {
    const it = this.pointers.values();
    const a = it.next().value as PointerSample;
    const b = (it.next().value as PointerSample | undefined) ?? a;
    return [a, b];
  }
}

function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function midpoint(a: { x: number; y: number }, b: { x: number; y: number }): { x: number; y: number } {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
