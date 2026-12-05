import { REGION_ATTRIBUTE } from '../../../core/artwork/artwork-parser';
import { ColorMap } from '../../../domain/coloring-engine/coloring-engine';
import { HexColor, LoadedArtwork, RegionDefinition, RegionId } from '../../../domain/models/artwork.model';

/**
 * Pinta la ilustración en el DOM.
 * - Inserta el SVG una sola vez y guarda una referencia directa a cada región.
 * - Al sincronizar, solo toca los nodos cuyo color cambió: el coste no crece con
 *   la complejidad de la plantilla Angular, porque no la usa.
 */
export class SvgRenderer {
  private svg: SVGSVGElement | null = null;
  private readonly regions = new Map<RegionId, { el: SVGGraphicsElement; def: RegionDefinition }>();
  private readonly applied = new Map<RegionId, HexColor>();

  get root(): SVGSVGElement | null {
    return this.svg;
  }

  mount(host: HTMLElement, artwork: LoadedArtwork): SVGSVGElement {
    this.unmount();
    const doc = new DOMParser().parseFromString(artwork.svgMarkup, 'image/svg+xml');
    const svg = host.ownerDocument.importNode(doc.documentElement, true) as unknown as SVGSVGElement;
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.setAttribute('role', 'group');
    svg.setAttribute('aria-label', artwork.definition.title);
    svg.classList.add('artwork-svg');

    const defs = new Map(artwork.definition.regions.map((r) => [r.id, r]));
    for (const el of Array.from(svg.querySelectorAll<SVGGraphicsElement>(`[${REGION_ATTRIBUTE}]`))) {
      const id = el.getAttribute(REGION_ATTRIBUTE);
      const def = id ? defs.get(id) : undefined;
      if (!id || !def) {
        continue;
      }
      el.classList.add('region');
      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', '0');
      el.removeAttribute('fill');
      this.regions.set(id, { el, def });
    }

    host.replaceChildren(svg);
    this.svg = svg;
    return svg;
  }

  /**
   * Aplica los colores. Devuelve las regiones que cambiaron.
   */
  sync(colors: ColorMap): RegionId[] {
    const changed: RegionId[] = [];
    for (const [id, { el, def }] of this.regions) {
      const color = colors.get(id) ?? def.initialColor;
      if (this.applied.get(id) === color) {
        continue;
      }
      el.setAttribute('fill', color);
      el.setAttribute('aria-label', `${def.name}, color ${color}`);
      this.applied.set(id, color);
      changed.push(id);
    }
    return changed;
  }

  appliedColor(regionId: RegionId): HexColor | undefined {
    return this.applied.get(regionId);
  }

  /** Breve destello sobre una región recién pintada (feedback táctil visual). */
  pulse(regionId: RegionId): void {
    const el = this.regions.get(regionId)?.el;
    if (el && typeof el.animate === 'function') {
      el.animate([{ opacity: 0.55 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
    }
  }

  unmount(): void {
    this.svg?.remove();
    this.svg = null;
    this.regions.clear();
    this.applied.clear();
  }
}
