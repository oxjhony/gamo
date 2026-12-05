import { contrastingInk, isHexColor, normalizeHex } from './color';

describe('color', () => {
  it('normaliza a #rrggbb en minúsculas', () => {
    expect(normalizeHex('#ABC')).toBe('#aabbcc');
    expect(normalizeHex(' #FF8800 ')).toBe('#ff8800');
  });

  it('rechaza colores no válidos', () => {
    expect(() => normalizeHex('red')).toThrow();
    expect(() => normalizeHex('#12345')).toThrow();
    expect(isHexColor('#12')).toBe(false);
    expect(isHexColor(42)).toBe(false);
    expect(isHexColor('#0f0')).toBe(true);
  });

  it('elige tinta legible', () => {
    expect(contrastingInk('#ffffff')).toBe('#1f1f1f');
    expect(contrastingInk('#000000')).toBe('#ffffff');
  });
});
