import { Viewport } from './viewport';

describe('Viewport', () => {
  let vp: Viewport;

  beforeEach(() => {
    vp = new Viewport({ minScale: 1, maxScale: 8 });
    vp.setSize(400, 600);
  });

  it('empieza ajustado (escala 1, sin desplazamiento)', () => {
    expect(vp.transform).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it('mantiene fijo el punto focal al hacer zoom', () => {
    const focus = { x: 120, y: 300 };
    const contentBefore = vp.toContent(focus.x, focus.y);
    vp.zoomAt(2, focus.x, focus.y);
    const contentAfter = vp.toContent(focus.x, focus.y);
    expect(vp.transform.scale).toBe(2);
    expect(contentAfter.x).toBeCloseTo(contentBefore.x);
    expect(contentAfter.y).toBeCloseTo(contentBefore.y);
  });

  it('limita la escala entre min y max', () => {
    vp.zoomAt(100, 200, 300);
    expect(vp.transform.scale).toBe(8);
    vp.zoomAt(0.0001, 200, 300);
    expect(vp.transform.scale).toBe(1);
    expect(vp.transform.x).toBe(0);
    expect(vp.transform.y).toBe(0);
  });

  it('a escala 1 no permite desplazar', () => {
    expect(vp.panBy(50, 50)).toBe(false);
    expect(vp.transform).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it('con zoom desplaza sin salirse de los bordes', () => {
    vp.zoomAt(2, 0, 0); // contenido 800x1200
    vp.panBy(-100, -50);
    expect(vp.transform).toEqual({ scale: 2, x: -100, y: -50 });
    vp.panBy(-10000, -10000);
    expect(vp.transform.x).toBe(400 - 800);
    expect(vp.transform.y).toBe(600 - 1200);
    vp.panBy(10000, 10000);
    expect(vp.transform.x).toBe(0);
    expect(vp.transform.y).toBe(0);
  });

  it('reajusta límites al cambiar de tamaño (rotación)', () => {
    vp.zoomAt(2, 0, 0);
    vp.panBy(-400, -600);
    vp.setSize(600, 400);
    expect(vp.transform.x).toBeGreaterThanOrEqual(600 - 1200);
    expect(vp.transform.y).toBeGreaterThanOrEqual(400 - 800);
  });

  it('ignora factores no válidos', () => {
    expect(vp.zoomAt(NaN, 0, 0)).toBe(false);
    expect(vp.zoomAt(-1, 0, 0)).toBe(false);
  });
});
