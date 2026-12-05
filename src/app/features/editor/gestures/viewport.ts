/**
 * Matemática de zoom y desplazamiento del lienzo. TypeScript puro.
 *
 * Coordenadas:
 * - "pantalla": píxeles relativos a la esquina superior izquierda del contenedor visible.
 * - "contenido": píxeles del escenario a escala 1 (la ilustración ajustada al contenedor).
 *
 * pantalla = contenido * scale + (x, y)
 */
export interface ViewportTransform {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

export interface ViewportOptions {
  /** Escala mínima. 1 = ilustración completa ajustada al contenedor. */
  readonly minScale: number;
  readonly maxScale: number;
}

export const DEFAULT_VIEWPORT_OPTIONS: ViewportOptions = { minScale: 1, maxScale: 8 };

export class Viewport {
  private width = 0;
  private height = 0;
  private scale = 1;
  private x = 0;
  private y = 0;

  constructor(private readonly options: ViewportOptions = DEFAULT_VIEWPORT_OPTIONS) {
    if (options.minScale <= 0 || options.maxScale < options.minScale) {
      throw new Error('Límites de escala no válidos');
    }
    this.scale = options.minScale;
  }

  get transform(): ViewportTransform {
    return { scale: this.scale, x: this.x, y: this.y };
  }

  get size(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  /** Actualiza el tamaño del contenedor (rotación o cambio de resolución) y reajusta los límites. */
  setSize(width: number, height: number): void {
    this.width = Math.max(0, width);
    this.height = Math.max(0, height);
    this.clamp();
  }

  /**
   * Multiplica la escala por `factor` manteniendo fijo el punto de pantalla (focusX, focusY).
   * El contenido bajo los dedos o el cursor se queda bajo ellos.
   * @returns true si la transformación cambió.
   */
  zoomAt(factor: number, focusX: number, focusY: number): boolean {
    if (!Number.isFinite(factor) || factor <= 0) {
      return false;
    }
    const before = this.transform;
    const nextScale = clampNumber(this.scale * factor, this.options.minScale, this.options.maxScale);
    const k = nextScale / this.scale;
    this.x = focusX - (focusX - this.x) * k;
    this.y = focusY - (focusY - this.y) * k;
    this.scale = nextScale;
    this.clamp();
    return !sameTransform(before, this.transform);
  }

  /** Desplaza el contenido en píxeles de pantalla. @returns true si cambió. */
  panBy(dx: number, dy: number): boolean {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
      return false;
    }
    const before = this.transform;
    this.x += dx;
    this.y += dy;
    this.clamp();
    return !sameTransform(before, this.transform);
  }

  /** Vuelve a la vista completa ajustada. */
  reset(): void {
    this.scale = this.options.minScale;
    this.x = 0;
    this.y = 0;
    this.clamp();
  }

  /** Convierte un punto de pantalla a coordenadas de contenido. */
  toContent(screenX: number, screenY: number): { x: number; y: number } {
    return { x: (screenX - this.x) / this.scale, y: (screenY - this.y) / this.scale };
  }

  /**
   * Impide que el contenido se salga de la vista: con zoom, los bordes del escenario
   * no pueden despegarse de los del contenedor; a escala ≤ 1 se centra.
   */
  private clamp(): void {
    this.x = clampAxis(this.x, this.width, this.scale);
    this.y = clampAxis(this.y, this.height, this.scale);
  }
}

function clampAxis(offset: number, extent: number, scale: number): number {
  const scaled = extent * scale;
  if (scaled <= extent) {
    return (extent - scaled) / 2;
  }
  return clampNumber(offset, extent - scaled, 0);
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function sameTransform(a: ViewportTransform, b: ViewportTransform): boolean {
  return a.scale === b.scale && a.x === b.x && a.y === b.y;
}
