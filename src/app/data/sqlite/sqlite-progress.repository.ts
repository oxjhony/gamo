import { Injectable, inject } from '@angular/core';
import { ArtworkId } from '../../domain/models/artwork.model';
import { ProgressRepository, SavedProgress } from '../../domain/ports/progress.repository';
import { SqliteDatabase } from './sqlite-database.service';

interface ProgressRow {
  artwork_id: string;
  artwork_version: number;
  completed_regions_json: string;
  selected_color_id: string | null;
  completed_count: number;
  total_regions: number;
  updated_at: number;
}

@Injectable({ providedIn: 'root' })
export class SqliteProgressRepository implements ProgressRepository {
  private readonly db = inject(SqliteDatabase);

  async load(artworkId: ArtworkId): Promise<SavedProgress | null> {
    const rows = await this.db.query<ProgressRow>('SELECT * FROM coloring_progress WHERE artwork_id = ?;', [artworkId]);
    return rows.length > 0 ? toProgress(rows[0]) : null;
  }

  save(progress: SavedProgress): Promise<void> {
    return this.db.write([
      {
        sql: `INSERT INTO coloring_progress
                (artwork_id, artwork_version, completed_regions_json, selected_color_id,
                 completed_count, total_regions, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(artwork_id) DO UPDATE SET
                artwork_version        = excluded.artwork_version,
                completed_regions_json = excluded.completed_regions_json,
                selected_color_id      = excluded.selected_color_id,
                completed_count        = excluded.completed_count,
                total_regions          = excluded.total_regions,
                updated_at             = excluded.updated_at;`,
        values: [
          progress.artworkId,
          progress.artworkVersion,
          JSON.stringify(progress.completedRegions),
          progress.selectedColorId,
          progress.completedCount,
          progress.totalRegions,
          progress.updatedAt,
        ],
      },
    ]);
  }

  remove(artworkId: ArtworkId): Promise<void> {
    return this.db.write([{ sql: 'DELETE FROM coloring_progress WHERE artwork_id = ?;', values: [artworkId] }]);
  }

  async listAll(): Promise<readonly SavedProgress[]> {
    const rows = await this.db.query<ProgressRow>('SELECT * FROM coloring_progress ORDER BY updated_at DESC;');
    return rows.map(toProgress);
  }
}

function toProgress(row: ProgressRow): SavedProgress {
  let completed: string[] = [];
  try {
    const parsed: unknown = JSON.parse(row.completed_regions_json);
    if (Array.isArray(parsed)) {
      completed = parsed.filter((id): id is string => typeof id === 'string');
    }
  } catch {
    // JSON corrupto: se trata como sin progreso en lugar de romper la apertura.
  }
  return {
    artworkId: row.artwork_id,
    artworkVersion: Number(row.artwork_version),
    completedRegions: completed,
    selectedColorId: row.selected_color_id ?? null,
    completedCount: Number(row.completed_count),
    totalRegions: Number(row.total_regions),
    updatedAt: Number(row.updated_at),
  };
}
