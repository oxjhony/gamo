import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  afterRenderEffect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { CompletionState } from '../../../../domain/coloring-engine/coloring-engine';
import { LoadedArtwork, RegionId } from '../../../../domain/models/artwork.model';
import { GestureInterpreter, PointerSample } from '../../gestures/gesture-interpreter';
import { Viewport } from '../../gestures/viewport';
import { SvgRenderer } from '../../rendering/svg-renderer';
import { RegionSelectionService } from '../../services/region-selection.service';

const MIN_SCALE = 1;
const MAX_SCALE = 8;

/**
 * Lienzo de coloreado: muestra el SVG y traduce los gestos.
 * - 1 dedo quieto → toque sobre una región (emite `regionTap`).
 * - 1 dedo que se mueve → desplazamiento.
 * - 2 dedos → zoom y desplazamiento, sin colorear nunca.
 * - Rueda del ratón → zoom en web y escritorio.
 * No conoce el motor ni el historial: recibe el estado de completado y emite toques.
 * Las etiquetas numéricas no interceptan toques, así que tocar un número selecciona su región.
 */
@Component({
  selector: 'app-coloring-canvas',
  template: `<div class="cc-viewport" #viewport data-testid="canvas-viewport">
    <div class="cc-stage" #stage data-testid="canvas-stage"></div>
  </div>`,
  styleUrl: './coloring-canvas.component.scss',
  // Sin encapsulación: el SVG se inserta por código y no lleva los atributos de Angular.
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ColoringCanvasComponent {
  readonly artwork = input.required<LoadedArtwork>();
  readonly completed = input.required<CompletionState>();
  /** Regiones pendientes del número seleccionado. */
  readonly highlighted = input<ReadonlySet<RegionId>>(new Set());
  readonly regionTap = output<RegionId>();

  /** Escala actual (1 = ilustración completa). Se actualiza al terminar cada gesto. */
  readonly scale = signal(1);
  readonly minScale = MIN_SCALE;
  readonly maxScale = MAX_SCALE;

  private readonly viewportRef = viewChild.required<ElementRef<HTMLDivElement>>('viewport');
  private readonly stageRef = viewChild.required<ElementRef<HTMLDivElement>>('stage');
  private readonly selection = inject(RegionSelectionService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly renderer = new SvgRenderer();
  private readonly viewport = new Viewport({ minScale: MIN_SCALE, maxScale: MAX_SCALE });
  private readonly gestures = new GestureInterpreter(this.viewport);
  private readonly downTargets = new Map<number, EventTarget | null>();
  private mountedArtwork: LoadedArtwork | null = null;
  private pendingPulse: RegionId | null = null;
  private containerRect: DOMRect | null = null;
  private frame = 0;

  constructor() {
    afterRenderEffect(() => {
      const artwork = this.artwork();
      const completed = this.completed();
      const highlighted = this.highlighted();
      if (artwork !== this.mountedArtwork) {
        const svg = this.renderer.mount(this.stageRef().nativeElement, artwork);
        this.selection.attach(svg);
        this.mountedArtwork = artwork;
        this.resetView();
      }
      const changed = this.renderer.sync(completed, highlighted);
      const { regionLabel } = this.i18n.t().editor;
      this.renderer.setAccessibleLabels(this.i18n.content(artwork.definition.title), (region, isCompleted) =>
        regionLabel(this.i18n.content(region.name), region.number, isCompleted),
      );
      if (this.pendingPulse && changed.includes(this.pendingPulse)) {
        this.renderer.pulse(this.pendingPulse);
      }
      this.pendingPulse = null;
    });

    afterNextRender(() => this.bindEvents());

    this.destroyRef.onDestroy(() => {
      cancelAnimationFrame(this.frame);
      this.selection.detach();
      this.renderer.unmount();
    });
  }

  /** Vuelve a mostrar la ilustración completa. */
  resetView(): void {
    this.viewport.reset();
    this.applyTransform();
    this.commitScale();
  }

  /** Aviso visual de color incorrecto sobre una región. */
  flashError(regionId: RegionId): void {
    this.renderer.flashError(regionId);
  }

  /** Zoom centrado (botones +/-). */
  zoomBy(factor: number): void {
    const { width, height } = this.viewport.size;
    if (this.viewport.zoomAt(factor, width / 2, height / 2)) {
      this.applyTransform();
    }
    this.commitScale();
  }

  private bindEvents(): void {
    const el = this.viewportRef().nativeElement;

    const sample = (e: PointerEvent): PointerSample => {
      const rect = this.containerRect ?? el.getBoundingClientRect();
      return { id: e.pointerId, x: e.clientX - rect.left, y: e.clientY - rect.top, time: e.timeStamp };
    };

    const onDown = (e: PointerEvent): void => {
      if (e.pointerType === 'mouse' && e.button !== 0) {
        return;
      }
      if (this.gestures.activePointers === 0) {
        this.containerRect = el.getBoundingClientRect();
      }
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Algunos entornos (p. ej. punteros sintéticos) no permiten capturar; no es imprescindible.
      }
      this.downTargets.set(e.pointerId, e.target);
      this.gestures.down(sample(e));
    };

    const onMove = (e: PointerEvent): void => {
      if (!this.downTargets.has(e.pointerId)) {
        return;
      }
      const result = this.gestures.move(sample(e));
      if (result.type === 'viewport') {
        this.stageRef().nativeElement.classList.add('is-gesturing');
        this.scheduleTransform();
      }
    };

    const onUp = (e: PointerEvent): void => {
      if (!this.downTargets.has(e.pointerId)) {
        return;
      }
      const target = this.downTargets.get(e.pointerId) ?? null;
      const rect = this.containerRect ?? el.getBoundingClientRect();
      const result = this.gestures.up(sample(e));
      this.downTargets.delete(e.pointerId);
      if (result.type === 'tap') {
        const regionId =
          this.selection.resolveFromTarget(target) ??
          this.selection.resolveFromPoint(rect.left + result.x, rect.top + result.y);
        if (regionId) {
          this.pendingPulse = regionId;
          this.regionTap.emit(regionId);
        }
      }
      this.endGestureIfIdle();
    };

    const onCancel = (e: PointerEvent): void => {
      this.gestures.cancel(e.pointerId);
      this.downTargets.delete(e.pointerId);
      this.endGestureIfIdle();
    };

    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const unit = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 0.05 : 0.0015;
      if (this.viewport.zoomAt(Math.exp(-e.deltaY * unit), e.clientX - rect.left, e.clientY - rect.top)) {
        this.applyTransform();
        this.commitScale();
      }
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== 'Enter' && e.key !== ' ') {
        return;
      }
      const regionId = this.selection.resolveFromTarget(e.target);
      if (regionId) {
        e.preventDefault();
        this.pendingPulse = regionId;
        this.regionTap.emit(regionId);
      }
    };

    const onContextMenu = (e: Event): void => e.preventDefault();

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onCancel);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('keydown', onKeyDown);
    el.addEventListener('contextmenu', onContextMenu);

    const resize = new ResizeObserver(([entry]) => {
      this.viewport.setSize(entry.contentRect.width, entry.contentRect.height);
      this.applyTransform();
      this.commitScale();
    });
    resize.observe(el);
    const rect = el.getBoundingClientRect();
    this.viewport.setSize(rect.width, rect.height);
    this.applyTransform();

    this.destroyRef.onDestroy(() => {
      resize.disconnect();
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onCancel);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('keydown', onKeyDown);
      el.removeEventListener('contextmenu', onContextMenu);
    });
  }

  private endGestureIfIdle(): void {
    if (this.gestures.activePointers > 0) {
      return;
    }
    this.containerRect = null;
    this.stageRef().nativeElement.classList.remove('is-gesturing');
    this.applyTransform();
    this.commitScale();
  }

  /** Agrupa las actualizaciones de transformación en un frame de animación. */
  private scheduleTransform(): void {
    if (this.frame) {
      return;
    }
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.applyTransform();
    });
  }

  /**
   * Publica la escala final y ajusta el tamaño en pantalla de los números.
   * Durante el gesto los números escalan con el escenario (sin coste por frame); al terminar,
   * se limitan para que sigan siendo legibles sin tapar las regiones.
   */
  private commitScale(): void {
    const { scale } = this.viewport.transform;
    this.scale.set(scale);
    const { width, height } = this.viewport.size;
    const vb = this.mountedArtwork?.definition.viewBox;
    if (vb && vb.width > 0 && vb.height > 0 && width > 0 && height > 0) {
      const fit = Math.min(width / vb.width, height / vb.height);
      this.renderer.setLabelScale(fit * scale);
    }
  }

  private applyTransform(): void {
    const { scale, x, y } = this.viewport.transform;
    this.stageRef().nativeElement.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  }
}
