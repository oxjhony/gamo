/**
 * Preferencias del usuario. TypeScript puro.
 */
import { LanguagePreference, isLanguage } from '../i18n/language';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface UserPreferences {
  /** Resaltar al abrir el editor las regiones pendientes del número seleccionado. */
  readonly highlightPending: boolean;
  /** Vibración breve al acertar o fallar. */
  readonly haptics: boolean;
  readonly theme: ThemePreference;
  /** "system": el idioma del dispositivo. */
  readonly language: LanguagePreference;
}

export type PreferenceKey = keyof UserPreferences;

export const DEFAULT_PREFERENCES: UserPreferences = {
  highlightPending: true,
  haptics: true,
  theme: 'system',
  language: 'system',
};

const THEMES: readonly string[] = ['system', 'light', 'dark'];

/** Convierte lo guardado en preferencias válidas. Lo que falta o no es válido toma el valor por defecto. */
export function parsePreferences(raw: Readonly<Record<string, string>>): UserPreferences {
  const theme = raw['theme'];
  const language = raw['language'];
  return {
    highlightPending: parseBoolean(raw['highlightPending'], DEFAULT_PREFERENCES.highlightPending),
    haptics: parseBoolean(raw['haptics'], DEFAULT_PREFERENCES.haptics),
    theme: theme !== undefined && THEMES.includes(theme) ? (theme as ThemePreference) : DEFAULT_PREFERENCES.theme,
    language: isLanguage(language) ? language : DEFAULT_PREFERENCES.language,
  };
}

export function serializePreference(value: UserPreferences[PreferenceKey]): string {
  return String(value);
}

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  return fallback;
}
