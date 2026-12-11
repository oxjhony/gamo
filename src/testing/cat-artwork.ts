import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ArtworkCatalogIndex, ArtworkSource } from '../app/domain/ports/artwork-source.port';

/** Lee la ilustración real del gato desde disco, para probar con el contenido de verdad. */
const base = resolve(process.cwd(), 'src/assets/artworks/cat-01');

export const CAT_ID = 'cat-01';
export const CAT_SVG = readFileSync(resolve(base, 'art.svg'), 'utf-8');
export const CAT_META: unknown = JSON.parse(readFileSync(resolve(base, 'meta.json'), 'utf-8'));

export class FileArtworkSource implements ArtworkSource {
  async loadCatalog(): Promise<ArtworkCatalogIndex> {
    return {
      categories: [{ id: 'animales', title: 'Animales' }],
      entries: [{ id: CAT_ID, title: 'Gato', svg: 'art.svg', meta: 'meta.json', category: 'animales', featured: true }],
    };
  }
  async loadMeta(): Promise<unknown> {
    return structuredClone(CAT_META);
  }
  async loadSvg(): Promise<string> {
    return CAT_SVG;
  }
}
