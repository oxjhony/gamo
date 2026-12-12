import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { TestBed } from '@angular/core/testing';
import { LANGUAGES } from '../../domain/i18n/language';
import { PreferencesService } from '../preferences/preferences.service';
import { I18nService, translateContent } from './i18n.service';

const ASSETS = resolve(process.cwd(), 'src/assets/artworks');
const readJson = <T>(file: string): T => JSON.parse(readFileSync(resolve(ASSETS, file), 'utf-8')) as T;

describe('I18nService', () => {
  const setDevice = (...languages: string[]): void => {
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(languages);
  };

  afterEach(() => vi.restoreAllMocks());

  it('sigue el idioma del dispositivo, también si cambia con la app abierta', () => {
    setDevice('pt-BR');
    const i18n = TestBed.inject(I18nService);
    i18n.start();
    expect(i18n.t().tabs.home).toBe('Início');

    setDevice('fr-FR');
    window.dispatchEvent(new Event('languagechange'));
    expect(i18n.t().tabs.home).toBe('Accueil');
    TestBed.tick();
    expect(document.documentElement.lang).toBe('fr-FR');
  });

  it('el idioma elegido en Perfil manda sobre el del dispositivo', async () => {
    setDevice('es-CO');
    const i18n = TestBed.inject(I18nService);
    expect(i18n.content('Gato')).toBe('Gato');
    await TestBed.inject(PreferencesService).set('language', 'en');
    expect(i18n.language()).toBe('en');
    expect(i18n.content('Gato')).toBe('Cat');
  });
});

describe('translateContent', () => {
  it('conserva el número de las regiones numeradas y deja igual lo que no conoce', () => {
    expect(translateContent('en', 'Zona negro 12')).toBe('Black area 12');
    expect(translateContent('en', 'Texto sin traducir')).toBe('Texto sin traducir');
  });

  // Si falla al añadir una ilustración: agrega los textos que falten en core/i18n/content/*.ts.
  it('todo el catálogo está traducido a todos los idiomas', () => {
    const catalog = readJson<{
      categories: { title: string; description?: string }[];
      artworks: { id: string; title: string }[];
    }>('catalog.json');
    const texts = new Set<string>();
    const add = (text: string | undefined): void => {
      if (text) {
        texts.add(text);
      }
    };
    for (const category of catalog.categories) {
      add(category.title);
      add(category.description);
    }
    for (const artwork of catalog.artworks) {
      const meta = readJson<{ title: string; palette: { colors: { name?: string }[] }; regions: { name: string }[] }>(
        `${artwork.id}/meta.json`,
      );
      add(artwork.title);
      add(meta.title);
      meta.palette.colors.forEach((c) => add(c.name));
      meta.regions.forEach((r) => add(r.name));
    }
    // Textos que se escriben igual en el otro idioma.
    const SAME: Record<string, string[]> = {
      en: ['Collar'],
      pt: ['Gato', 'Verde', 'Rosa', 'Azul', 'Sol', 'Barriga', 'Nariz', 'Objetos', 'Letra O', 'Letra C'],
      fr: [],
    };
    for (const language of LANGUAGES.filter((l) => l !== 'es')) {
      const missing = [...texts].filter((s) => translateContent(language, s) === s && !SAME[language].includes(s));
      expect(missing, language).toEqual([]);
    }
  });
});
