import { resolveLocale } from './language';

describe('resolveLocale', () => {
  it('usa el idioma del dispositivo y conserva su región', () => {
    expect(resolveLocale('system', ['es-CO', 'en-US'])).toEqual({ language: 'es', locale: 'es-CO' });
    expect(resolveLocale('system', ['pt-BR'])).toEqual({ language: 'pt', locale: 'pt-BR' });
    expect(resolveLocale('system', ['fr_CA'])).toEqual({ language: 'fr', locale: 'fr-CA' });
  });

  it('salta los idiomas sin traducción y respeta el orden del dispositivo', () => {
    expect(resolveLocale('system', ['ja-JP', 'fr-FR', 'es-ES']).language).toBe('fr');
  });

  it('sin ningún idioma disponible usa inglés', () => {
    expect(resolveLocale('system', ['ja-JP'])).toEqual({ language: 'en', locale: 'en' });
    expect(resolveLocale('system', [])).toEqual({ language: 'en', locale: 'en' });
  });

  it('la elección del usuario manda sobre el dispositivo', () => {
    expect(resolveLocale('en', ['es-CO'])).toEqual({ language: 'en', locale: 'en' });
    expect(resolveLocale('es', ['en-US', 'es-MX'])).toEqual({ language: 'es', locale: 'es-MX' });
  });

  it('una etiqueta mal formada no rompe las fechas', () => {
    expect(resolveLocale('system', ['es-@@'])).toEqual({ language: 'es', locale: 'es' });
  });
});
