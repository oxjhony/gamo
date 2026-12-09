import { REGION_ATTRIBUTE } from '../../../core/artwork/artwork-parser';
import { CompletionState } from '../../../domain/coloring-engine/coloring-engine';
import {
  ColoringColor,
  HexColor,
  LoadedArtwork,
  Point,
  RegionDefinition,
  RegionId,
  ViewBox,
} from '../../../domain/models/artwork.model';

const SVG_NS = 'http://www.w3.org/2000/svg';

interface RenderedRegion {
  readonly el: SVGGraphicsElement;
  readonly def: RegionDefinition;
  readonly color: ColoringColor;
  readonly label: SVGTextElement;
}

interface AppliedState {
  completed: boolean;
  highlighted: boolean;
}

/**
 * Pinta la ilustración en el DOM.
 * - Inserta el SVG una sola vez y guarda una referencia directa a cada región.
 * - Añade una capa independiente de etiquetas numéricas, encima de rellenos y contornos,
 *   que no intercepta toques (`pointer-events: none`).
 * - Al sincronizar, solo toca los nodos cuyo estado cambió.
 * - Ilustraciones con foto ("revelar la imagen"): debajo de las regiones, que quedan transparentes,
 *   se dibuja la foto desteñida y, encima, la foto a color recortada por un `<clipPath>` que
 *   contiene una copia de cada región completada.
 */
export class SvgRenderer {
  private svg: SVGSVGElement | null = null;
  private readonly regions = new Map<RegionId, RenderedRegion>();
  private readonly applied = new Map<RegionId, AppliedState>();
  /** Solo en ilustraciones con foto: el recorte que deja ver la foto a color. */
  private revealClip: SVGClipPathElement | null = null;
  private readonly revealShapes = new Map<RegionId, Element>();

  get root(): SVGSVGElement | null {
    return this.svg;
  }

  mount(host: HTMLElement, artwork: LoadedArtwork): SVGSVGElement {
    this.unmount();
    const { definition } = artwork;
    const doc = new DOMParser().parseFromString(artwork.svgMarkup, 'image/svg+xml');
    const svg = host.ownerDocument.importNode(doc.documentElement, true) as unknown as SVGSVGElement;
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.setAttribute('role', 'group');
    svg.setAttribute('aria-label', definition.title);
    svg.classList.add('artwork-svg');

    if (definition.photo) {
      this.mountPhotoLayers(svg, definition.id, definition.photo.src, definition.viewBox);
    }

    const colors = new Map(definition.palette.colors.map((c) => [c.id, c]));
    const defs = new Map(definition.regions.map((r) => [r.id, r]));

    const labels = host.ownerDocument.createElementNS(SVG_NS, 'g');
    labels.setAttribute('class', 'region-labels');
    labels.setAttribute('pointer-events', 'none');
    labels.setAttribute('aria-hidden', 'true');

    for (const el of Array.from(svg.querySelectorAll<SVGGraphicsElement>(`[${REGION_ATTRIBUTE}]`))) {
      const id = el.getAttribute(REGION_ATTRIBUTE);
      const def = id ? defs.get(id) : undefined;
      const color = def ? colors.get(def.colorId) : undefined;
      if (!id || !def || !color) {
        continue;
      }
      el.classList.add('region');
      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', '0');
      el.removeAttribute('fill');

      const label = host.ownerDocument.createElementNS(SVG_NS, 'text');
      label.setAttribute('class', 'region-label');
      label.setAttribute('data-label-for', id);
      label.setAttribute('text-anchor', 'middle');
      label.setAttribute('dominant-baseline', 'central');
      label.textContent = String(def.number);
      labels.appendChild(label);

      this.regions.set(id, { el, def, color, label });
    }

    // La capa de etiquetas va al final: por encima de rellenos y contornos.
    svg.appendChild(labels);
    host.replaceChildren(svg);
    this.svg = svg;

    // Posición: la de los metadatos si cae dentro de la región visible; si no, se calcula.
    for (const region of this.regions.values()) {
      const pos = this.resolveLabelPosition(region);
      const size = region.def.labelSize ?? this.estimateLabelSize(region.el);
      region.label.setAttribute('x', String(pos.x));
      region.label.setAttribute('y', String(pos.y));
      region.label.setAttribute('font-size', String(size));
      region.label.setAttribute('stroke-width', String(Math.max(0.6, size * 0.18)));
    }
    return svg;
  }

  /**
   * Aplica el estado: color de cada región, visibilidad de su número y resaltado.
   * Devuelve las regiones cuyo estado de completado cambió.
   */
  sync(completed: CompletionState, highlighted: ReadonlySet<RegionId>): RegionId[] {
    const changed: RegionId[] = [];
    for (const [id, region] of this.regions) {
      const isCompleted = completed.has(id);
      const isHighlighted = !isCompleted && highlighted.has(id);
      const prev = this.applied.get(id);
      if (prev && prev.completed === isCompleted && prev.highlighted === isHighlighted) {
        continue;
      }
      if (!prev || prev.completed !== isCompleted) {
        const fill: HexColor = isCompleted ? region.color.hex : region.def.initialColor;
        region.el.setAttribute('fill', fill);
        region.el.classList.toggle('is-completed', isCompleted);
        region.el.setAttribute('data-completed', String(isCompleted));
        region.el.setAttribute(
          'aria-label',
          `${region.def.name}, número ${region.def.number}, ${isCompleted ? 'completada' : 'pendiente'}`,
        );
        // Número completado: se oculta.
        region.label.classList.toggle('is-completed', isCompleted);
        this.setRevealed(id, region.el, isCompleted);
        if (prev) {
          changed.push(id);
        }
      }
      region.el.classList.toggle('is-highlighted', isHighlighted);
      region.label.classList.toggle('is-highlighted', isHighlighted);
      this.applied.set(id, { completed: isCompleted, highlighted: isHighlighted });
    }
    return changed;
  }

  /** Breve destello sobre una región recién completada. */
  pulse(regionId: RegionId): void {
    const el = this.regions.get(regionId)?.el;
    if (el && typeof el.animate === 'function') {
      el.animate([{ opacity: 0.55 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
    }
  }

  /** Aviso visual discreto de color incorrecto: la región y su número parpadean, sin cambiar de color. */
  flashError(regionId: RegionId): void {
    const region = this.regions.get(regionId);
    if (!region) {
      return;
    }
    for (const el of [region.el, region.label]) {
      el.classList.remove('is-error');
      // Fuerza el reinicio de la animación CSS.
      void (el as unknown as HTMLElement).getBoundingClientRect?.();
      el.classList.add('is-error');
    }
    setTimeout(() => {
      region.el.classList.remove('is-error');
      region.label.classList.remove('is-error');
    }, 450);
  }

  labelFor(regionId: RegionId): SVGTextElement | undefined {
    return this.regions.get(regionId)?.label;
  }

  unmount(): void {
    this.svg?.remove();
    this.svg = null;
    this.regions.clear();
    this.applied.clear();
    this.revealClip = null;
    this.revealShapes.clear();
  }

  /** Capas de foto al fondo del SVG: base desteñida y foto a color recortada por las regiones completadas. */
  private mountPhotoLayers(svg: SVGSVGElement, artworkId: string, src: string, vb: ViewBox): void {
    const doc = svg.ownerDocument;
    svg.classList.add('is-photo');
    const clipId = `photo-reveal-${artworkId}`;
    const clip = doc.createElementNS(SVG_NS, 'clipPath') as SVGClipPathElement;
    clip.setAttribute('id', clipId);

    const image = (cls: string): Element => {
      const img = doc.createElementNS(SVG_NS, 'image');
      img.setAttribute('class', cls);
      img.setAttribute('href', src);
      img.setAttribute('x', String(vb.x));
      img.setAttribute('y', String(vb.y));
      img.setAttribute('width', String(vb.width));
      img.setAttribute('height', String(vb.height));
      img.setAttribute('preserveAspectRatio', 'none');
      img.setAttribute('pointer-events', 'none');
      img.setAttribute('aria-hidden', 'true');
      return img;
    };
    const base = image('photo-base');
    const color = image('photo-color');
    color.setAttribute('clip-path', `url(#${clipId})`);

    // Al principio del documento: todo lo demás (regiones, contornos, números) queda encima.
    const first = svg.firstChild;
    svg.insertBefore(clip, first);
    svg.insertBefore(base, first);
    svg.insertBefore(color, first);
    this.revealClip = clip;
  }

  /** Añade o quita la copia de la región en el recorte de la foto a color. */
  private setRevealed(id: RegionId, el: SVGGraphicsElement, revealed: boolean): void {
    if (!this.revealClip) {
      return;
    }
    const existing = this.revealShapes.get(id);
    if (!revealed) {
      existing?.remove();
      this.revealShapes.delete(id);
      return;
    }
    if (existing) {
      return;
    }
    const shape = el.ownerDocument.createElementNS(SVG_NS, el.localName);
    for (const name of SHAPE_ATTRIBUTES) {
      const value = el.getAttribute(name);
      if (value !== null) {
        shape.setAttribute(name, value);
      }
    }
    // En un clipPath manda clip-rule, no fill-rule. Se hereda del grupo si la región no lo declara.
    const rule = el.closest('[fill-rule]')?.getAttribute('fill-rule');
    if (rule) {
      shape.setAttribute('clip-rule', rule);
    }
    this.revealClip.appendChild(shape);
    this.revealShapes.set(id, shape);
  }

  /**
   * Posición de la etiqueta dentro de la parte visible de la región.
   * Usa la de los metadatos si es válida; si no (o si falta), busca el punto visible
   * más alejado de los bordes en una rejilla sobre la caja de la región.
   * Sin geometría disponible (p. ej. jsdom), usa la de los metadatos o el centro del viewBox.
   */
  private resolveLabelPosition(region: RenderedRegion): Point {
    const declared = region.def.labelPosition;
    if (!canTestGeometry(region.el)) {
      return declared ?? this.viewBoxCenter();
    }
    if (declared && this.isVisibleInside(region, declared)) {
      return declared;
    }
    return this.computeLabelPosition(region) ?? declared ?? this.viewBoxCenter();
  }

  private computeLabelPosition(region: RenderedRegion): Point | null {
    let box: DOMRect;
    try {
      box = region.el.getBBox();
    } catch {
      return null;
    }
    if (box.width <= 0 || box.height <= 0) {
      return null;
    }
    const steps = 16;
    const grid: boolean[][] = [];
    for (let i = 0; i <= steps; i++) {
      grid.push([]);
      for (let j = 0; j <= steps; j++) {
        const p = { x: box.x + (box.width * i) / steps, y: box.y + (box.height * j) / steps };
        grid[i].push(this.isVisibleInside(region, p));
      }
    }
    // Para cada punto interior, distancia (en celdas) al punto exterior más cercano.
    let best: { i: number; j: number; d: number } | null = null;
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j <= steps; j++) {
        if (!grid[i][j]) {
          continue;
        }
        let d = Number.POSITIVE_INFINITY;
        for (let a = 0; a <= steps; a++) {
          for (let b = 0; b <= steps; b++) {
            if (!grid[a][b]) {
              d = Math.min(d, Math.hypot(a - i, b - j));
            }
          }
        }
        d = Math.min(d, i + 1, j + 1, steps - i + 1, steps - j + 1);
        if (!best || d > best.d) {
          best = { i, j, d };
        }
      }
    }
    return best ? { x: box.x + (box.width * best.i) / steps, y: box.y + (box.height * best.j) / steps } : null;
  }

  /** El punto está dentro de la región y no lo tapa ninguna región dibujada encima. */
  private isVisibleInside(region: RenderedRegion, p: Point): boolean {
    if (!pointInFill(region.el, p)) {
      return false;
    }
    let above = false;
    for (const other of this.regions.values()) {
      if (other === region) {
        above = true;
        continue;
      }
      if (above && pointInFill(other.el, p)) {
        return false;
      }
    }
    return true;
  }

  private estimateLabelSize(el: SVGGraphicsElement): number {
    try {
      const box = el.getBBox();
      return Math.max(6, Math.min(24, Math.min(box.width, box.height) * 0.35));
    } catch {
      return 12;
    }
  }

  private viewBoxCenter(): Point {
    const vb = this.svg?.viewBox?.baseVal;
    return vb && vb.width > 0 ? { x: vb.x + vb.width / 2, y: vb.y + vb.height / 2 } : { x: 0, y: 0 };
  }
}

/** Atributos de geometría que se copian al recorte de la foto. */
const SHAPE_ATTRIBUTES = ['d', 'x', 'y', 'width', 'height', 'cx', 'cy', 'r', 'rx', 'ry', 'points', 'transform'];

function canTestGeometry(el: SVGGraphicsElement): boolean {
  return typeof (el as SVGGeometryElement).isPointInFill === 'function' && typeof DOMPoint === 'function';
}

function pointInFill(el: SVGGraphicsElement, p: Point): boolean {
  try {
    return (el as SVGGeometryElement).isPointInFill(new DOMPoint(p.x, p.y));
  } catch {
    return false;
  }
}
