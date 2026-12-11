import { Injectable, inject } from '@angular/core';
import { SettingsRepository } from '../../domain/ports/settings.repository';
import { SqliteDatabase } from './sqlite-database.service';

interface SettingRow {
  key: string;
  value: string;
}

@Injectable({ providedIn: 'root' })
export class SqliteSettingsRepository implements SettingsRepository {
  private readonly db = inject(SqliteDatabase);

  async loadAll(): Promise<Readonly<Record<string, string>>> {
    const rows = await this.db.query<SettingRow>('SELECT key, value FROM app_setting;');
    return Object.fromEntries(rows.map((r) => [r.key, String(r.value)]));
  }

  save(key: string, value: string): Promise<void> {
    return this.db.write([
      {
        sql: `INSERT INTO app_setting (key, value, updated_at) VALUES (?, ?, ?)
              ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;`,
        values: [key, value, Date.now()],
      },
    ]);
  }
}
