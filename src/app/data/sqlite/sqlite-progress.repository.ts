import { Injectable, inject } from '@angular/core';
import { isHexColor, normalizeHex } from '../../domain/color/color';
import { ArtworkId, HexColor } from '../../domain/models/artwork.model';
import { PaletteRepository, ProgressRepository, SavedProgress } from '../../domain/ports/progress.repository';
import { SqliteDatabase } from './sqlite-database.service';

interface SessionRow {
  artwork_id: string;
  artwork_version: number;
  fills_json: string;
  colored_regions: number;
  total_regions: number;
  updated_at: number;
}

@Injectable({ providedIn: 'root' })
export class SqliteProgressRepository implements ProgressRepository {
  private readonly db = inject(SqliteDatabase);

  async load(artworkId: ArtworkId): Promise<SavedProgress | null> {
    const rows = await this.db.query<SessionRow>('SELECT * FROM coloring_session WHERE artwork_id = ?;', [artworkId]);
    return rows.length > 0 ? toProgress(rows[0]) : null;
  }

  save(progress: SavedProgress): Promise<void> {
    return this.db.write([
      {
        sql: `INSERT INTO coloring_session
                (artwork_id, artwork_version, fills_json, colored_regions, total_regions, updated_at)
              VALUES (?, ?, ?, ?, ?, ?)
              ON CONFLICT(artwork_id) DO UPDATE SET
                artwork_version = excluded.artwork_version,
                fills_json      = excluded.fills_json,
                colored_regions = excluded.colored_regions,
                total_regions   = excluded.total_regions,
                updated_at      = excluded.updated_at;`,
        values: [
          progress.artworkId,
          progress.artworkVersion,
          JSON.stringify(progress.fills),
          progress.coloredRegions,
          progress.totalRegions,
          progress.updatedAt,
        ],
      },
    ]);
  }

  remove(artworkId: ArtworkId): Promise<void> {
    return this.db.write([{ sql: 'DELETE FROM coloring_session WHERE artwork_id = ?;', values: [artworkId] }]);
  }

  async listAll(): Promise<readonly SavedProgress[]> {
    const rows = await this.db.query<SessionRow>('SELECT * FROM coloring_session ORDER BY updated_at DESC;');
    return rows.map(toProgress);
  }
}

@Injectable({ providedIn: 'root' })
export class SqlitePaletteRepository implements PaletteRepository {
  private readonly db = inject(SqliteDatabase);

  async listCustomColors(): Promise<readonly HexColor[]> {
    const rows = await this.db.query<{ color: string }>('SELECT color FROM custom_color ORDER BY created_at ASC;');
    return rows.map((r) => r.color).filter(isHexColor).map(normalizeHex);
  }

  addCustomColor(color: HexColor): Promise<void> {
    return this.db.write([
      {
        sql: 'INSERT OR IGNORE INTO custom_color (color, created_at) VALUES (?, ?);',
        values: [normalizeHex(color), Date.now()],
      },
    ]);
  }
}

function toProgress(row: SessionRow): SavedProgress {
  let fills: Record<string, HexColor> = {};
  try {
    const parsed: unknown = JSON.parse(row.fills_json);
    if (parsed && typeof parsed === 'object') {
      fills = parsed as Record<string, HexColor>;
    }
  } catch {
    // JSON corrupto: se trata como sin progreso en lugar de romper la apertura.
  }
  return {
    artworkId: row.artwork_id,
    artworkVersion: Number(row.artwork_version),
    fills,
    coloredRegions: Number(row.colored_regions),
    totalRegions: Number(row.total_regions),
    updatedAt: Number(row.updated_at),
  };
}
