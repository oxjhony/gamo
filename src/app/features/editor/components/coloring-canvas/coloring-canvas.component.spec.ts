import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CAT_ID, CAT_META, CAT_SVG } from '../../../../../testing/cat-artwork';
import { parseArtwork } from '../../../../core/artwork/artwork-parser';
import { ColorMap } from '../../../../domain/coloring-engine/coloring-engine';
import { LoadedArtwork, RegionId } from '../../../../domain/models/artwork.model';
import { RegionSelectionService } from '../../services/region-selection.service';
import { ColoringCanvasComponent } from './coloring-canvas.component';

@Component({
  imports: [ColoringCanvasComponent],
  template: `<app-coloring-canvas [artwork]="artwork" [colors]="colors()" (regionTap)="taps.push($event)" />`,
  providers: [RegionSelectionService],
})
class HostComponent {
  readonly artwork: LoadedArtwork = parseArtwork(CAT_ID, CAT_META, CAT_SVG);
  readonly colors = signal<ColorMap>(new Map());
  readonly taps: RegionId[] = [];
}

describe('ColoringCanvasComponent (DOM)', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let viewportEl: HTMLElement;

  const region = (id: string): SVGElement =>
    fixture.nativeElement.querySelector(`[data-region="${id}"]`) as SVGElement;

  const pointer = (type: string, target: Element, id: number, x: number, y: number): void => {
    target.dispatchEvent(
      new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch', isPrimary: id === 1 }),
    );
  };

  beforeEach(async () => {
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    await fixture.whenStable();
    fixture.detectChanges();
    viewportEl = fixture.nativeElement.querySelector('[data-testid="canvas-viewport"]');
  });

  it('monta el SVG con todas las regiones accesibles', () => {
    const regions = fixture.nativeElement.querySelectorAll('[data-region]');
    expect(regions.length).toBe(23);
    const head = region('head');
    expect(head.getAttribute('role')).toBe('button');
    expect(head.getAttribute('tabindex')).toBe('0');
    expect(head.getAttribute('aria-label')).toContain('Cabeza');
    expect(head.getAttribute('fill')).toBe('#ffffff');
  });

  it('un toque sobre una región emite su ID', () => {
    pointer('pointerdown', region('ear-left'), 1, 50, 50);
    pointer('pointerup', viewportEl, 1, 50, 50);
    pointer('pointerdown', region('nose'), 2, 80, 80);
    pointer('pointerup', viewportEl, 2, 81, 80);
    expect(host.taps).toEqual(['ear-left', 'nose']);
  });

  it('arrastrar no colorea', () => {
    pointer('pointerdown', region('head'), 1, 50, 50);
    pointer('pointermove', viewportEl, 1, 90, 90);
    pointer('pointerup', viewportEl, 1, 90, 90);
    expect(host.taps).toEqual([]);
  });

  it('dos dedos no colorean', () => {
    pointer('pointerdown', region('head'), 1, 50, 50);
    pointer('pointerdown', region('body'), 2, 120, 50);
    pointer('pointerup', viewportEl, 2, 120, 50);
    pointer('pointerup', viewportEl, 1, 50, 50);
    expect(host.taps).toEqual([]);
  });

  it('Enter sobre una región enfocada la colorea (teclado)', () => {
    region('tail').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(host.taps).toEqual(['tail']);
  });

  it('pinta los colores recibidos sin tocar las demás regiones', async () => {
    host.colors.set(new Map([['head', '#ff0000']]));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(region('head').getAttribute('fill')).toBe('#ff0000');
    expect(region('head').getAttribute('aria-label')).toBe('Cabeza, color #ff0000');
    expect(region('body').getAttribute('fill')).toBe('#ffffff');
  });
});
