import { DEFAULT_PREFERENCES, parsePreferences } from './preferences';

describe('parsePreferences', () => {
  it('sin datos devuelve los valores por defecto', () => {
    expect(parsePreferences({})).toEqual(DEFAULT_PREFERENCES);
  });

  it('lee los valores guardados', () => {
    expect(parsePreferences({ highlightPending: 'false', haptics: 'false', theme: 'dark', language: 'pt' })).toEqual({
      highlightPending: false,
      haptics: false,
      theme: 'dark',
      language: 'pt',
    });
  });

  it('ignora valores no válidos', () => {
    expect(parsePreferences({ highlightPending: 'quizá', theme: 'neón', language: 'xx' })).toEqual(DEFAULT_PREFERENCES);
  });
});
