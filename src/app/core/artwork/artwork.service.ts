import { Injectable, inject } from '@angular/core';
import { ArtworkId, ArtworkSummary, LoadedArtwork } from '../../domain/models/artwork.model';
import { ArtworkCatalogEntry } from '../../domain/ports/artwork-source.port';
import { parseArtwork } from './artwork-parser';
import { ARTWORK_SOURCE } from './artwork.tokens';

/**
 * Servicio de gestión de ilustraciones: lista el catálogo y carga, valida y cachea
 * cada ilustración. No sabe nada del coloreado.
 */
@Injectable({ providedIn: 'root' })
export class ArtworkService {
  private readonly source = inject(ARTWORK_SOURCE);
  private entries: Promise<readonly ArtworkCatalogEntry[]> | null = null;
  private readonly cache = new Map<ArtworkId, Promise<LoadedArtwork>>();

  async listArtworks(): Promise<ArtworkSummary[]> {
    const entries = await this.loadEntries();
    return entries.map((e) => ({ id: e.id, title: e.title, thumbnailUrl: e.thumbnail ?? e.svg }));
  }

  /** Carga una ilustración. Si falla, no se cachea, para permitir reintentar. */
  load(artworkId: ArtworkId): Promise<LoadedArtwork> {
    let pending = this.cache.get(artworkId);
    if (!pending) {
      pending = this.fetchAndParse(artworkId);
      this.cache.set(artworkId, pending);
      pending.catch(() => this.cache.delete(artworkId));
    }
    return pending;
  }

  private async fetchAndParse(artworkId: ArtworkId): Promise<LoadedArtwork> {
    const entries = await this.loadEntries();
    const entry = entries.find((e) => e.id === artworkId);
    if (!entry) {
      throw new Error(`La ilustración "${artworkId}" no existe en el catálogo`);
    }
    const [meta, svg] = await Promise.all([this.source.loadMeta(entry), this.source.loadSvg(entry)]);
    return parseArtwork(artworkId, meta, svg);
  }

  private loadEntries(): Promise<readonly ArtworkCatalogEntry[]> {
    if (!this.entries) {
      this.entries = this.source.listEntries();
      this.entries.catch(() => (this.entries = null));
    }
    return this.entries;
  }
}
