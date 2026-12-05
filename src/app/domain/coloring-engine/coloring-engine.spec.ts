import { ColoringPalette, RegionDefinition } from '../models/artwork.model';
import { ColoringEngine, UnknownRegionError } from './coloring-engine';

const palette: ColoringPalette = {
  id: 'p',
  illustrationId: 'cat',
  colors: [
    { id: 'orange', number: 1, hex: '#f4a261' },
    { id: 'pink', number: 2, hex: '#ff8fab' },
  ],
};

const region = (id: string, number: number, colorId: string): RegionDefinition => ({
  id,
  illustrationId: 'cat',
  name: id,
  number,
  colorId,
  initialColor: '#ffffff',
});

const regions = [region('head', 1, 'orange'), region('ear', 1, 'orange'), region('nose', 2, 'pink')];

describe('ColoringEngine (por números)', () => {
  let engine: ColoringEngine;

  beforeEach(() => (engine = new ColoringEngine(palette, regions)));

  it('empieza sin regiones completadas y con el color inicial', () => {
    const state = engine.initialState();
    expect(engine.completedCount(state)).toBe(0);
    expect(engine.currentColor(state, 'head')).toBe('#ffffff');
    expect(engine.progress(state)).toBe(0);
  });

  it('rellena solo cuando el color corresponde al número de la región', () => {
    const result = engine.fill(engine.initialState(), 'head', 'orange');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const state = result.change.state;
    expect(engine.isCompleted(state, 'head')).toBe(true);
    expect(engine.currentColor(state, 'head')).toBe('#f4a261');
    // Las demás regiones no cambian.
    expect(engine.isCompleted(state, 'ear')).toBe(false);
    expect(engine.currentColor(state, 'nose')).toBe('#ffffff');
  });

  it('rechaza un color incorrecto sin modificar la región e indica el que necesita', () => {
    const state = engine.initialState();
    const result = engine.fill(state, 'nose', 'orange');
    expect(result).toEqual({ ok: false, reason: 'wrong-color', required: palette.colors[1] });
    expect(engine.isCompleted(state, 'nose')).toBe(false);
    expect(engine.completedCount(state)).toBe(0);
  });

  it('no cuenta dos veces una región ya completada', () => {
    const first = engine.fill(engine.initialState(), 'head', 'orange');
    if (!first.ok) throw new Error('debería completar');
    const again = engine.fill(first.change.state, 'head', 'orange');
    expect(again.ok).toBe(false);
    expect(again.ok === false && again.reason).toBe('already-completed');
    expect(engine.completedCount(first.change.state)).toBe(1);
  });

  it('informa regiones y colores inexistentes', () => {
    expect(engine.fill(engine.initialState(), 'tail', 'orange')).toEqual({ ok: false, reason: 'unknown-region' });
    expect(engine.fill(engine.initialState(), 'head', 'blue')).toEqual({ ok: false, reason: 'unknown-color' });
    expect(() => engine.clear(engine.initialState(), 'tail')).toThrow(UnknownRegionError);
  });

  it('valida la paleta y las referencias de las regiones', () => {
    expect(() => new ColoringEngine(palette, [region('a', 1, 'blue')])).toThrow(/inexistente/);
    expect(() => new ColoringEngine(palette, [region('a', 2, 'orange')])).toThrow(/número 2/);
    expect(() => new ColoringEngine(palette, [regions[0], regions[0]])).toThrow(/duplicado/);
    const dupNumber: ColoringPalette = {
      ...palette,
      colors: [palette.colors[0], { id: 'x', number: 1, hex: '#000000' }],
    };
    expect(() => new ColoringEngine(dupNumber, [])).toThrow(/Número duplicado/);
  });

  it('cuenta pendientes por número y calcula el progreso total', () => {
    let state = engine.initialState();
    expect(engine.colorProgress(state).map((c) => [c.color.number, c.remaining, c.total])).toEqual([
      [1, 2, 2],
      [2, 1, 1],
    ]);
    expect(engine.pendingRegionsFor(state, 'orange')).toEqual(['head', 'ear']);

    const r = engine.fill(state, 'ear', 'orange');
    if (!r.ok) throw new Error();
    state = r.change.state;
    expect(engine.pendingRegionsFor(state, 'orange')).toEqual(['head']);
    expect(engine.colorProgress(state)[0]).toMatchObject({ remaining: 1, isCompleted: false });
    expect(engine.progress(state)).toBeCloseTo(1 / 3);

    const r2 = engine.fill(state, 'head', 'orange');
    if (!r2.ok) throw new Error();
    expect(engine.colorProgress(r2.change.state)[0]).toMatchObject({ remaining: 0, isCompleted: true });
    expect(engine.isComplete(r2.change.state)).toBe(false);
  });

  it('borra una región completada y restablece todo con diffs reversibles', () => {
    let state = engine.initialState();
    for (const [id, color] of [['head', 'orange'], ['nose', 'pink']] as const) {
      const r = engine.fill(state, id, color);
      if (!r.ok) throw new Error();
      state = r.change.state;
    }
    const cleared = engine.clear(state, 'head')!;
    expect(engine.isCompleted(cleared.state, 'head')).toBe(false);
    expect(engine.clear(cleared.state, 'head')).toBeNull();

    const reset = engine.reset(state)!;
    expect(engine.completedCount(reset.state)).toBe(0);
    const undone = engine.applyDiffs(reset.state, reset.diffs, 'backward');
    expect([...undone].sort()).toEqual(['head', 'nose']);
    expect(engine.reset(engine.initialState())).toBeNull();
  });

  it('serializa y restaura ignorando datos corruptos', () => {
    const r = engine.fill(engine.initialState(), 'nose', 'pink');
    if (!r.ok) throw new Error();
    const snapshot = engine.snapshot(r.change.state);
    expect(snapshot).toEqual(['nose']);
    const restored = engine.restore(JSON.parse(JSON.stringify(snapshot)));
    expect(engine.isCompleted(restored, 'nose')).toBe(true);
    expect(engine.restore(['nose', 'tail', 42]).size).toBe(1);
    expect(engine.restore({ head: '#ff0000' }).size).toBe(0);
    expect(engine.restore(null).size).toBe(0);
  });

  it('expone el estado completo de cada región', () => {
    const r = engine.fill(engine.initialState(), 'head', 'orange');
    if (!r.ok) throw new Error();
    const head = engine.regionStates(r.change.state).find((x) => x.id === 'head')!;
    expect(head).toMatchObject({ number: 1, colorId: 'orange', isCompleted: true, currentColor: '#f4a261' });
  });
});
