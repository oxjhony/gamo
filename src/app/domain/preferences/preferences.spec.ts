import { DEFAULT_PREFERENCES, parsePreferences } from './preferences';

describe('parsePreferences', () => {
  it('sin datos devuelve los valores por defecto', () => {
    expect(parsePreferences({})).toEqual(DEFAULT_PREFERENCES);
  });

  it('lee los valores guardados', () => {
    expect(parsePreferences({ highlightPending: 'false', haptics: 'false', theme: 'dark' })).toEqual({
      highlightPending: false,
      haptics: false,
      theme: 'dark',
    });
  });

  it('ignora valores no válidos', () => {
    expect(parsePreferences({ highlightPending: 'quizá', theme: 'neón' })).toEqual(DEFAULT_PREFERENCES);
  });
});
