/**
 * Migraciones de esquema versionadas.
 * Una migración publicada NO se edita nunca: los cambios van en una migración nueva.
 */
export interface Migration {
  readonly version: number;
  readonly statements: readonly string[];
}

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    statements: [
      `CREATE TABLE IF NOT EXISTS coloring_session (
        artwork_id       TEXT PRIMARY KEY NOT NULL,
        artwork_version  INTEGER NOT NULL,
        fills_json       TEXT NOT NULL,
        colored_regions  INTEGER NOT NULL,
        total_regions    INTEGER NOT NULL,
        updated_at       INTEGER NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS custom_color (
        color       TEXT PRIMARY KEY NOT NULL,
        created_at  INTEGER NOT NULL
      );`,
    ],
  },
];
