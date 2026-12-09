import { Injectable } from '@angular/core';
import { ArtworkCatalogEntry, ArtworkSource } from '../../domain/ports/artwork-source.port';

const CATALOG_URL = 'assets/artworks/catalog.json';

/** Lee las ilustraciones empaquetadas en la app (disponibles sin conexión). */
@Injectable({ providedIn: 'root' })
export class AssetArtworkSource implements ArtworkSource {
  async listEntries(): Promise<readonly ArtworkCatalogEntry[]> {
    const data = await fetchJson(CATALOG_URL);
    const list = (data as { artworks?: unknown }).artworks;
    if (!Array.isArray(list)) {
      throw new Error('catalog.json no contiene una lista "artworks"');
    }
    return list.map((item: Record<string, unknown>) => {
      const { id, title, svg, meta, thumbnail } = item;
      if (
        typeof id !== 'string' ||
        typeof title !== 'string' ||
        typeof svg !== 'string' ||
        typeof meta !== 'string' ||
        (thumbnail !== undefined && typeof thumbnail !== 'string')
      ) {
        throw new Error(`Entrada de catálogo no válida: ${JSON.stringify(item)}`);
      }
      return { id, title, svg, meta, ...(thumbnail ? { thumbnail } : {}) };
    });
  }

  loadMeta(entry: ArtworkCatalogEntry): Promise<unknown> {
    return fetchJson(entry.meta);
  }

  async loadSvg(entry: ArtworkCatalogEntry): Promise<string> {
    const response = await fetch(entry.svg);
    if (!response.ok) {
      throw new Error(`No se pudo cargar ${entry.svg} (${response.status})`);
    }
    return response.text();
  }
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`No se pudo cargar ${url} (${response.status})`);
  }
  return response.json();
}
