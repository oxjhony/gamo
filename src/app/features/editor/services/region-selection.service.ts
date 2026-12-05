import { Injectable, signal } from '@angular/core';
import { REGION_ATTRIBUTE } from '../../../core/artwork/artwork-parser';
import { RegionId } from '../../../domain/models/artwork.model';

/**
 * Servicio de selección de regiones: traduce un elemento o un punto de pantalla
 * a la región de la ilustración que hay debajo, y recuerda la última seleccionada.
 *
 * Usa el hit-testing nativo del navegador sobre la geometría real del SVG,
 * así respeta las curvas, el orden de apilado y la transformación de zoom.
 */
@Injectable()
export class RegionSelectionService {
  private root: SVGSVGElement | null = null;
  private readonly elements = new Map<RegionId, SVGGraphicsElement>();

  readonly selectedRegion = signal<RegionId | null>(null);

  /** Registra las regiones de un SVG recién montado. */
  attach(root: SVGSVGElement): void {
    this.root = root;
    this.elements.clear();
    for (const el of Array.from(root.querySelectorAll<SVGGraphicsElement>(`[${REGION_ATTRIBUTE}]`))) {
      const id = el.getAttribute(REGION_ATTRIBUTE);
      if (id) {
        this.elements.set(id, el);
      }
    }
  }

  detach(): void {
    this.root = null;
    this.elements.clear();
    this.selectedRegion.set(null);
  }

  get regionCount(): number {
    return this.elements.size;
  }

  elementFor(regionId: RegionId): SVGGraphicsElement | undefined {
    return this.elements.get(regionId);
  }

  /** Región a la que pertenece el elemento: el propio elemento o un ancestro dentro del SVG. */
  resolveFromTarget(target: EventTarget | null): RegionId | null {
    if (!this.root || !(target instanceof Element) || !this.root.contains(target)) {
      return null;
    }
    const regionEl = target.closest(`[${REGION_ATTRIBUTE}]`);
    const id = regionEl?.getAttribute(REGION_ATTRIBUTE) ?? null;
    return id !== null && this.elements.get(id) === regionEl ? id : null;
  }

  /** Región bajo un punto de la ventana (coordenadas de cliente). */
  resolveFromPoint(clientX: number, clientY: number): RegionId | null {
    const doc = this.root?.ownerDocument;
    if (!doc || typeof doc.elementFromPoint !== 'function') {
      return null;
    }
    return this.resolveFromTarget(doc.elementFromPoint(clientX, clientY));
  }

  select(regionId: RegionId | null): void {
    this.selectedRegion.set(regionId !== null && this.elements.has(regionId) ? regionId : null);
  }
}
