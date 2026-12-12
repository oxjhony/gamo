import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CAT_ID, CAT_META, CAT_SVG } from '../../../../../testing/cat-artwork';
import { parseArtwork } from '../../../../core/artwork/artwork-parser';
import { PreferencesService } from '../../../../core/preferences/preferences.service';
import { CompletionState } from '../../../../domain/coloring-engine/coloring-engine';
import { LoadedArtwork, RegionId } from '../../../../domain/models/artwork.model';
import { RegionSelectionService } from '../../services/region-selection.service';
import { ColoringCanvasComponent } from './coloring-canvas.component';

@Component({
  imports: [ColoringCanvasComponent],
  template: `<app-coloring-canvas
    [artwork]="artwork"
    [completed]="completed()"
    [highlighted]="highlighted()"
    (regionTap)="taps.push($event)"
  />`,
  providers: [RegionSelectionService],
})
class HostComponent {
  readonly artwork: LoadedArtwork = parseArtwork(CAT_ID, CAT_META, CAT_SVG);
  readonly completed = signal<CompletionState>(new Set());
  readonly highlighted = signal<ReadonlySet<RegionId>>(new Set());
  readonly taps: RegionId[] = [];
}

describe('ColoringCanvasComponent (DOM)', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let viewportEl: HTMLElement;

  const q = <T extends Element>(sel: string): T => fixture.nativeElement.querySelector(sel) as T;
  const region = (id: string): SVGElement => q(`[data-region="${id}"]`);
  const label = (id: string): SVGTextElement => q(`[data-label-for="${id}"]`);

  const pointer = (type: string, target: Element, id: number, x: number, y: number): void => {
    target.dispatchEvent(
      new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch', isPrimary: id === 1 }),
    );
  };

  const render = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    await TestBed.inject(PreferencesService).set('language', 'es');
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    await render();
    viewportEl = q('[data-testid="canvas-viewport"]');
  });

  it('monta las 23 regiones accesibles con su número', () => {
    expect(fixture.nativeElement.querySelectorAll('[data-region]').length).toBe(23);
    const head = region('head');
    expect(head.getAttribute('role')).toBe('button');
    expect(head.getAttribute('tabindex')).toBe('0');
    expect(head.getAttribute('aria-label')).toBe('Cabeza, número 4, pendiente');
    expect(head.getAttribute('fill')).toBe('#ffffff');
  });

  it('dibuja los números en una capa independiente, encima y sin interceptar toques', () => {
    const layer = q<SVGGElement>('.region-labels');
    const svg = q<SVGSVGElement>('svg.artwork-svg');
    expect(layer.getAttribute('pointer-events')).toBe('none');
    expect(svg.lastElementChild).toBe(layer);
    expect(layer.querySelectorAll('text').length).toBe(23);
    // Las etiquetas no están dentro de las formas: la geometría no cambia.
    expect(region('head').querySelector('text')).toBeNull();

    expect(label('head').textContent).toBe('4');
    expect(label('head').getAttribute('x')).toBe('200');
    expect(label('head').getAttribute('y')).toBe('118');
    expect(label('nose').textContent).toBe('6');
    expect(label('background').textContent).toBe('1');
  });

  it('al completar una región pinta su color, oculta su número y actualiza la accesibilidad', async () => {
    host.completed.set(new Set(['head']));
    await render();
    expect(region('head').getAttribute('fill')).toBe('#f4a261');
    expect(region('head').getAttribute('aria-label')).toBe('Cabeza, número 4, completada');
    expect(label('head').classList.contains('is-completed')).toBe(true);
    // Las demás siguen igual.
    expect(region('body').getAttribute('fill')).toBe('#ffffff');
    expect(label('body').classList.contains('is-completed')).toBe(false);

    host.completed.set(new Set());
    await render();
    expect(region('head').getAttribute('fill')).toBe('#ffffff');
    expect(label('head').classList.contains('is-completed')).toBe(false);
  });

  it('resalta solo las regiones pendientes indicadas', async () => {
    host.highlighted.set(new Set(['nose', 'ear-left-inner']));
    host.completed.set(new Set(['ear-left-inner']));
    await render();
    expect(region('nose').classList.contains('is-highlighted')).toBe(true);
    expect(region('ear-left-inner').classList.contains('is-highlighted')).toBe(false); // completada
    expect(region('head').classList.contains('is-highlighted')).toBe(false);
  });

  it('un toque sobre una región emite su ID', () => {
    pointer('pointerdown', region('ear-left'), 1, 50, 50);
    pointer('pointerup', viewportEl, 1, 50, 50);
    pointer('pointerdown', region('nose'), 2, 80, 80);
    pointer('pointerup', viewportEl, 2, 81, 80);
    expect(host.taps).toEqual(['ear-left', 'nose']);
  });

  it('arrastrar o usar dos dedos no emite toques', () => {
    pointer('pointerdown', region('head'), 1, 50, 50);
    pointer('pointermove', viewportEl, 1, 90, 90);
    pointer('pointerup', viewportEl, 1, 90, 90);
    pointer('pointerdown', region('head'), 2, 50, 50);
    pointer('pointerdown', region('body'), 3, 120, 50);
    pointer('pointerup', viewportEl, 3, 120, 50);
    pointer('pointerup', viewportEl, 2, 50, 50);
    expect(host.taps).toEqual([]);
  });

  it('Enter sobre una región enfocada la selecciona (teclado)', () => {
    region('tail').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(host.taps).toEqual(['tail']);
  });
});
