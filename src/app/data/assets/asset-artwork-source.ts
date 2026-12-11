import { Injectable } from '@angular/core';
import { Category } from '../../domain/models/artwork.model';
import { ArtworkCatalogEntry, ArtworkCatalogIndex, ArtworkSource } from '../../domain/ports/artwork-source.port';

const CATALOG_URL = 'assets/artworks/catalog.json';

/** Lee las ilustraciones empaquetadas en la app (disponibles sin conexión). */
@Injectable({ providedIn: 'root' })
export class AssetArtworkSource implements ArtworkSource {
  async loadCatalog(): Promise<ArtworkCatalogIndex> {
    return parseCatalog(await fetchJson(CATALOG_URL));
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

/** Valida catalog.json. Exportada para probarla sin red. */
export function parseCatalog(data: unknown): ArtworkCatalogIndex {
  const { artworks, categories } = (data ?? {}) as { artworks?: unknown; categories?: unknown };
  if (!Array.isArray(artworks)) {
    throw new Error('catalog.json no contiene una lista "artworks"');
  }
  if (!Array.isArray(categories)) {
    throw new Error('catalog.json no contiene una lista "categories"');
  }
  const parsedCategories = categories.map((item: Record<string, unknown>): Category => {
    const { id, title, description } = item ?? {};
    if (typeof id !== 'string' || typeof title !== 'string' || (description !== undefined && typeof description !== 'string')) {
      throw new Error(`Categoría no válida: ${JSON.stringify(item)}`);
    }
    return { id, title, ...(description ? { description } : {}) };
  });
  const categoryIds = new Set(parsedCategories.map((c) => c.id));
  const entries = artworks.map((item: Record<string, unknown>): ArtworkCatalogEntry => {
    const { id, title, svg, meta, thumbnail, category, featured } = item ?? {};
    if (
      typeof id !== 'string' ||
      typeof title !== 'string' ||
      typeof svg !== 'string' ||
      typeof meta !== 'string' ||
      typeof category !== 'string' ||
      (thumbnail !== undefined && typeof thumbnail !== 'string') ||
      (featured !== undefined && typeof featured !== 'boolean')
    ) {
      throw new Error(`Entrada de catálogo no válida: ${JSON.stringify(item)}`);
    }
    if (!categoryIds.has(category)) {
      throw new Error(`La ilustración "${id}" usa la categoría "${category}", que no está en "categories"`);
    }
    return { id, title, svg, meta, category, featured: featured === true, ...(thumbnail ? { thumbnail } : {}) };
  });
  return { categories: parsedCategories, entries };
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`No se pudo cargar ${url} (${response.status})`);
  }
  return response.json();
}
