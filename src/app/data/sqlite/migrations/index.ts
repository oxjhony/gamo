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
  {
    // Coloreado por números: se guarda qué regiones están completadas y el número seleccionado.
    // Los datos de la v1 (coloreado libre) no son compatibles con la regla número-color y se descartan.
    version: 2,
    statements: [
      `DROP TABLE IF EXISTS coloring_session;`,
      `DROP TABLE IF EXISTS custom_color;`,
      `CREATE TABLE IF NOT EXISTS coloring_progress (
        artwork_id              TEXT PRIMARY KEY NOT NULL,
        artwork_version         INTEGER NOT NULL,
        completed_regions_json  TEXT NOT NULL,
        selected_color_id       TEXT,
        completed_count         INTEGER NOT NULL,
        total_regions           INTEGER NOT NULL,
        updated_at              INTEGER NOT NULL
      );`,
    ],
  },
  {
    // Preferencias del usuario (clave-valor).
    version: 3,
    statements: [
      `CREATE TABLE IF NOT EXISTS app_setting (
        key         TEXT PRIMARY KEY NOT NULL,
        value       TEXT NOT NULL,
        updated_at  INTEGER NOT NULL
      );`,
    ],
  },
];
