import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection, SQLiteDBConnection } from '@capacitor-community/sqlite';
import { MIGRATIONS } from './migrations';

const DB_NAME = 'gamicolor';
/** Si la base no abre en este tiempo, se informa del error en vez de dejar la app esperando. */
const OPEN_TIMEOUT_MS = 15_000;

export interface SqlStatement {
  readonly sql: string;
  readonly values?: readonly unknown[];
}

/**
 * Única conexión SQLite de la app.
 * - Se abre la primera vez que se usa (si falla, no bloquea el arranque).
 * - Aplica las migraciones pendientes en una transacción.
 * - Ejecuta las escrituras en serie (cola de promesas) para evitar "database is locked".
 * - En web (jeep-sqlite) vuelca la base a IndexedDB después de cada escritura.
 */
@Injectable({ providedIn: 'root' })
export class SqliteDatabase {
  private readonly sqlite = new SQLiteConnection(CapacitorSQLite);
  private readonly isWeb = Capacitor.getPlatform() === 'web';
  private connection: Promise<SQLiteDBConnection> | null = null;
  private writeQueue: Promise<unknown> = Promise.resolve();

  async query<T>(sql: string, values: readonly unknown[] = []): Promise<T[]> {
    const db = await this.open();
    const result = await db.query(sql, [...values]);
    return (result.values ?? []) as T[];
  }

  /** Ejecuta las sentencias en una sola transacción, en serie con otras escrituras. */
  write(statements: readonly SqlStatement[]): Promise<void> {
    const task = this.writeQueue.then(async () => {
      const db = await this.open();
      await db.executeTransaction(statements.map((s) => ({ statement: s.sql, values: [...(s.values ?? [])] })));
      if (this.isWeb) {
        await this.sqlite.saveToStore(DB_NAME);
      }
    });
    // La cola sigue aunque una escritura falle; el error llega a quien la pidió.
    this.writeQueue = task.catch(() => undefined);
    return task;
  }

  private open(): Promise<SQLiteDBConnection> {
    if (!this.connection) {
      this.connection = withTimeout(this.initialize(), OPEN_TIMEOUT_MS, 'No se pudo abrir la base de datos local');
      this.connection.catch(() => (this.connection = null));
    }
    return this.connection;
  }

  private async initialize(): Promise<SQLiteDBConnection> {
    if (this.isWeb) {
      await this.prepareWebStore();
    }
    const consistent = (await this.sqlite.checkConnectionsConsistency()).result ?? false;
    const exists = (await this.sqlite.isConnection(DB_NAME, false)).result ?? false;
    const db =
      consistent && exists
        ? await this.sqlite.retrieveConnection(DB_NAME, false)
        : await this.sqlite.createConnection(DB_NAME, false, 'no-encryption', 1, false);
    await db.open();
    await this.migrate(db);
    return db;
  }

  private async migrate(db: SQLiteDBConnection): Promise<void> {
    await db.execute('CREATE TABLE IF NOT EXISTS schema_version (version INTEGER NOT NULL);', false);
    const rows = (await db.query('SELECT MAX(version) AS version FROM schema_version;')).values ?? [];
    const current = Number(rows[0]?.version ?? 0);
    const pending = MIGRATIONS.filter((m) => m.version > current).sort((a, b) => a.version - b.version);
    for (const migration of pending) {
      await db.executeTransaction([
        ...migration.statements.map((statement) => ({ statement, values: [] })),
        { statement: 'INSERT INTO schema_version (version) VALUES (?);', values: [migration.version] },
      ]);
    }
    if (this.isWeb && pending.length > 0) {
      await this.sqlite.saveToStore(DB_NAME);
    }
  }

  /** Registra el componente jeep-sqlite (SQLite WASM sobre IndexedDB). Solo en web. */
  private async prepareWebStore(): Promise<void> {
    const { defineCustomElements } = await import('jeep-sqlite/loader');
    await defineCustomElements(window);
    if (!document.querySelector('jeep-sqlite')) {
      const el = document.createElement('jeep-sqlite');
      el.setAttribute('wasmpath', 'assets');
      document.body.appendChild(el);
    }
    await customElements.whenDefined('jeep-sqlite');
    await this.sqlite.initWebStore();
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${message} (tiempo de espera agotado)`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
