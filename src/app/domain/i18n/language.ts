/**
 * Idiomas de la app y elección del más adecuado para el dispositivo. TypeScript puro.
 */

export const LANGUAGES = ['es', 'en', 'pt', 'fr'] as const;
export type Language = (typeof LANGUAGES)[number];

/** Se usa cuando ninguno de los idiomas del dispositivo está disponible. */
export const FALLBACK_LANGUAGE: Language = 'en';

export type LanguagePreference = 'system' | Language;

export interface ResolvedLocale {
  readonly language: Language;
  /** Etiqueta completa, con la región si se conoce ("es-CO"). Da formato a fechas y horas. */
  readonly locale: string;
}

export function isLanguage(value: unknown): value is Language {
  return (LANGUAGES as readonly unknown[]).includes(value);
}

/**
 * Elige el idioma. `deviceLocales` son los del dispositivo, por orden de preferencia.
 * - "system": el primero que la app tenga traducido; si no hay ninguno, inglés.
 * - Un idioma concreto: ese, con la región del dispositivo si coincide el idioma.
 */
export function resolveLocale(preference: LanguagePreference, deviceLocales: readonly string[]): ResolvedLocale {
  for (const tag of deviceLocales) {
    const language = tag.toLowerCase().split(/[-_]/)[0];
    if (isLanguage(language) && (preference === 'system' || preference === language)) {
      return { language, locale: validLocale(tag.replace(/_/g, '-')) ?? language };
    }
  }
  const language = preference === 'system' ? FALLBACK_LANGUAGE : preference;
  return { language, locale: language };
}

function validLocale(tag: string): string | null {
  try {
    return Intl.getCanonicalLocales(tag)[0] ?? null;
  } catch {
    return null;
  }
}
