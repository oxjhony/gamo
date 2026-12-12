import { DOCUMENT, Injectable, computed, effect, inject, signal } from '@angular/core';
import { Language, resolveLocale } from '../../domain/i18n/language';
import { PreferencesService } from '../preferences/preferences.service';
import contentEn from './content/en';
import contentFr from './content/fr';
import contentPt from './content/pt';
import en from './messages/en';
import es, { Messages } from './messages/es';
import fr from './messages/fr';
import pt from './messages/pt';

const MESSAGES: Readonly<Record<Language, Messages>> = { es, en, pt, fr };

/** El catálogo está escrito en español: ese idioma no necesita diccionario. */
const CONTENT: Readonly<Record<Language, Readonly<Record<string, string>>>> = {
  es: {},
  en: contentEn,
  pt: contentPt,
  fr: contentFr,
};

/** Traduce un texto del catálogo. Si no tiene traducción, lo devuelve en español. */
export function translateContent(language: Language, text: string): string {
  const dictionary = CONTENT[language];
  const exact = dictionary[text];
  if (exact) {
    return exact;
  }
  // "Zona negro 12" → traducción de "Zona negro" + " 12".
  const numbered = /^(.+) (\d+)$/.exec(text);
  const base = numbered ? dictionary[numbered[1]] : undefined;
  return numbered && base ? `${base} ${numbered[2]}` : text;
}

/**
 * Idioma de la app. Por defecto sigue el del dispositivo, también si cambia con la app abierta;
 * el usuario puede fijar otro en Perfil.
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly preferences = inject(PreferencesService);
  private readonly document = inject(DOCUMENT);
  private readonly deviceLocales = signal<readonly string[]>(this.readDeviceLocales());
  private readonly resolved = computed(() => resolveLocale(this.preferences.language(), this.deviceLocales()));
  private started = false;

  readonly language = computed(() => this.resolved().language);
  /** Con región ("es-CO"): para dar formato a fechas y horas. */
  readonly locale = computed(() => this.resolved().locale);
  /** Textos de la interfaz en el idioma actual. */
  readonly t = computed(() => MESSAGES[this.language()]);

  constructor() {
    effect(() => {
      this.document.documentElement.lang = this.locale();
    });
  }

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    const update = (): void => this.deviceLocales.set(this.readDeviceLocales());
    this.document.defaultView?.addEventListener('languagechange', update);
    // Al volver de los ajustes del teléfono, por si el WebView no avisó del cambio.
    this.document.addEventListener('visibilitychange', update);
  }

  /** Traduce un texto del catálogo (título, categoría, color o región). */
  content(text: string): string {
    return translateContent(this.language(), text);
  }

  private readDeviceLocales(): readonly string[] {
    const languages = this.document.defaultView?.navigator.languages;
    return languages ? [...languages] : [];
  }
}
