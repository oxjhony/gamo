import { GestureInterpreter } from './gesture-interpreter';
import { Viewport } from './viewport';

describe('GestureInterpreter', () => {
  let vp: Viewport;
  let g: GestureInterpreter;

  beforeEach(() => {
    vp = new Viewport({ minScale: 1, maxScale: 8 });
    vp.setSize(400, 400);
    g = new GestureInterpreter(vp, { tapSlop: 10, tapMaxDuration: 600 });
  });

  it('un toque quieto produce tap en la posición inicial', () => {
    g.down({ id: 1, x: 100, y: 120, time: 0 });
    g.move({ id: 1, x: 103, y: 122, time: 50 });
    expect(g.up({ id: 1, x: 103, y: 122, time: 90 })).toEqual({ type: 'tap', pointerId: 1, x: 100, y: 120 });
  });

  it('mover más allá de la tolerancia desplaza y no colorea', () => {
    vp.zoomAt(2, 0, 0);
    g.down({ id: 1, x: 200, y: 200, time: 0 });
    expect(g.move({ id: 1, x: 150, y: 170, time: 30 }).type).toBe('viewport');
    expect(vp.transform.x).toBe(-50);
    expect(vp.transform.y).toBe(-30);
    expect(g.up({ id: 1, x: 150, y: 170, time: 60 }).type).toBe('none');
  });

  it('un toque demasiado largo no colorea', () => {
    g.down({ id: 1, x: 100, y: 100, time: 0 });
    expect(g.up({ id: 1, x: 100, y: 100, time: 2000 }).type).toBe('none');
  });

  it('el pellizco hace zoom y nunca produce tap', () => {
    g.down({ id: 1, x: 150, y: 200, time: 0 });
    g.down({ id: 2, x: 250, y: 200, time: 10 });
    expect(g.move({ id: 1, x: 100, y: 200, time: 20 }).type).toBe('viewport');
    g.move({ id: 2, x: 300, y: 200, time: 30 });
    expect(vp.transform.scale).toBeCloseTo(2, 5);
    // Al soltar ambos dedos sin moverse tras el zoom: ningún toque.
    expect(g.up({ id: 2, x: 300, y: 200, time: 40 }).type).toBe('none');
    expect(g.up({ id: 1, x: 100, y: 200, time: 50 }).type).toBe('none');
  });

  it('el segundo dedo cancela el toque aunque no haya movimiento', () => {
    g.down({ id: 1, x: 100, y: 100, time: 0 });
    g.down({ id: 2, x: 200, y: 100, time: 5 });
    expect(g.up({ id: 2, x: 200, y: 100, time: 30 }).type).toBe('none');
    expect(g.up({ id: 1, x: 100, y: 100, time: 40 }).type).toBe('none');
  });

  it('tras el zoom, el dedo restante desplaza', () => {
    g.down({ id: 1, x: 150, y: 200, time: 0 });
    g.down({ id: 2, x: 250, y: 200, time: 0 });
    g.move({ id: 1, x: 50, y: 200, time: 10 });
    g.move({ id: 2, x: 350, y: 200, time: 20 });
    g.up({ id: 2, x: 350, y: 200, time: 30 });
    const before = vp.transform;
    expect(g.move({ id: 1, x: 30, y: 180, time: 40 }).type).toBe('viewport');
    expect(vp.transform.x).toBe(before.x - 20);
    expect(vp.transform.y).toBe(before.y - 20);
  });

  it('cancelar un puntero nunca produce tap', () => {
    g.down({ id: 1, x: 100, y: 100, time: 0 });
    g.cancel(1);
    expect(g.up({ id: 1, x: 100, y: 100, time: 10 }).type).toBe('none');
    expect(g.activePointers).toBe(0);
  });

  it('tras terminar un gesto, el siguiente toque funciona', () => {
    g.down({ id: 1, x: 150, y: 200, time: 0 });
    g.down({ id: 2, x: 250, y: 200, time: 0 });
    g.up({ id: 1, x: 150, y: 200, time: 10 });
    g.up({ id: 2, x: 250, y: 200, time: 10 });
    g.down({ id: 3, x: 50, y: 60, time: 100 });
    expect(g.up({ id: 3, x: 50, y: 60, time: 150 }).type).toBe('tap');
  });
});
