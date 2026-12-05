import { RegionDefinition } from '../models/artwork.model';
import { ColoringEngine, UnknownRegionError } from './coloring-engine';

const regions: RegionDefinition[] = [
  { id: 'head', artworkId: 'cat', name: 'Cabeza', initialColor: '#ffffff' },
  { id: 'ear', artworkId: 'cat', name: 'Oreja', initialColor: '#ffffff' },
  { id: 'nose', artworkId: 'cat', name: 'Nariz', initialColor: '#FFC0CB' },
];

describe('ColoringEngine', () => {
  let engine: ColoringEngine;

  beforeEach(() => (engine = new ColoringEngine(regions)));

  it('parte de los colores iniciales normalizados', () => {
    const colors = engine.initialColors();
    expect(colors.get('head')).toBe('#ffffff');
    expect(colors.get('nose')).toBe('#ffc0cb');
    expect(engine.coloredCount(colors)).toBe(0);
  });

  it('rellena solo la región indicada y no muta el estado anterior', () => {
    const before = engine.initialColors();
    const change = engine.fill(before, 'head', '#F4A261');
    expect(change).not.toBeNull();
    expect(change!.colors.get('head')).toBe('#f4a261');
    expect(change!.colors.get('ear')).toBe('#ffffff');
    expect(change!.colors.get('nose')).toBe('#ffc0cb');
    expect(before.get('head')).toBe('#ffffff');
    expect(change!.diffs).toEqual([{ regionId: 'head', before: '#ffffff', after: '#f4a261' }]);
  });

  it('permite cambiar el color de una región ya coloreada', () => {
    const first = engine.fill(engine.initialColors(), 'head', '#ff0000')!;
    const second = engine.fill(first.colors, 'head', '#0000ff')!;
    expect(second.colors.get('head')).toBe('#0000ff');
    expect(second.diffs[0]).toEqual({ regionId: 'head', before: '#ff0000', after: '#0000ff' });
  });

  it('no produce cambio si la región ya tiene ese color', () => {
    const first = engine.fill(engine.initialColors(), 'head', '#ff0000')!;
    expect(engine.fill(first.colors, 'head', '#FF0000')).toBeNull();
  });

  it('lanza error con regiones desconocidas', () => {
    expect(() => engine.fill(engine.initialColors(), 'tail', '#ff0000')).toThrow(UnknownRegionError);
  });

  it('rechaza IDs duplicados', () => {
    expect(() => new ColoringEngine([regions[0], regions[0]])).toThrow();
  });

  it('restablece todo y genera diffs reversibles', () => {
    let colors = engine.fill(engine.initialColors(), 'head', '#ff0000')!.colors;
    colors = engine.fill(colors, 'nose', '#000000')!.colors;
    const reset = engine.reset(colors)!;
    expect(reset.colors.get('head')).toBe('#ffffff');
    expect(reset.colors.get('nose')).toBe('#ffc0cb');
    expect(reset.diffs).toHaveLength(2);
    const undone = engine.applyDiffs(reset.colors, reset.diffs, 'backward');
    expect(undone.get('head')).toBe('#ff0000');
    expect(undone.get('nose')).toBe('#000000');
    expect(engine.reset(engine.initialColors())).toBeNull();
  });

  it('serializa solo lo modificado y lo restaura', () => {
    const colors = engine.fill(engine.initialColors(), 'ear', '#123456')!.colors;
    const snapshot = engine.snapshot(colors);
    expect(snapshot).toEqual({ ear: '#123456' });
    const restored = engine.restore(JSON.parse(JSON.stringify(snapshot)));
    expect(restored.get('ear')).toBe('#123456');
    expect(restored.get('head')).toBe('#ffffff');
  });

  it('ignora regiones desconocidas y colores corruptos al restaurar', () => {
    const restored = engine.restore({ head: '#00ff00', tail: '#ff0000', ear: 'rojo' });
    expect(restored.get('head')).toBe('#00ff00');
    expect(restored.has('tail')).toBe(false);
    expect(restored.get('ear')).toBe('#ffffff');
    expect(engine.restore(null).get('head')).toBe('#ffffff');
  });
});
