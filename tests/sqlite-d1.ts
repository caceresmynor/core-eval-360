import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MIGRATIONS_DIR = join(ROOT, 'migrations');

function toSqlParams(values: readonly unknown[]): SQLInputValue[] {
  return values.map((v) => {
    if (v === undefined || v === null) return null;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'bigint') return v;
    if (v instanceof Uint8Array) return v;
    if (typeof v === 'boolean') return v ? 1 : 0;
    return JSON.stringify(v);
  });
}

function makeMeta(changes = 0, lastRowId = 0): D1Meta & Record<string, unknown> {
  return {
    duration: 0,
    size_after: 0,
    rows_read: 0,
    rows_written: changes,
    last_row_id: lastRowId,
    changed_db: changes > 0,
    changes,
  };
}

class SqliteD1PreparedStatement {
  private readonly sqlite: DatabaseSync;
  private readonly query: string;
  private readonly params: readonly unknown[];

  constructor(sqlite: DatabaseSync, query: string, params: readonly unknown[] = []) {
    this.sqlite = sqlite;
    this.query = query;
    this.params = params;
  }

  bind(...values: unknown[]): SqliteD1PreparedStatement {
    return new SqliteD1PreparedStatement(this.sqlite, this.query, values);
  }

  first<T = unknown>(colName?: string): Promise<T | null> {
    const stmt = this.sqlite.prepare(this.query);
    const row = stmt.get(...toSqlParams(this.params)) as Record<string, unknown> | undefined;
    if (!row) return Promise.resolve(null);
    if (colName !== undefined) {
      return Promise.resolve((Reflect.get(row, colName) as T | undefined) ?? null);
    }
    return Promise.resolve(row as T);
  }

  all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const stmt = this.sqlite.prepare(this.query);
    const rows = stmt.all(...toSqlParams(this.params)) as T[];
    return Promise.resolve({ results: rows, success: true, meta: makeMeta(rows.length) });
  }

  run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const stmt = this.sqlite.prepare(this.query);
    const info = stmt.run(...toSqlParams(this.params));
    const changes = Number(info.changes);
    const lastRowId = Number(info.lastInsertRowid);
    return Promise.resolve({ results: [], success: true, meta: makeMeta(changes, lastRowId) });
  }

  raw<T = unknown[]>(options?: { columnNames?: boolean }): Promise<T[]> {
    const stmt = this.sqlite.prepare(this.query);
    const rows = stmt.all(...toSqlParams(this.params)) as Record<string, unknown>[];
    if (rows.length === 0) return Promise.resolve([]);
    const firstRow = rows[0];
    const columns = firstRow ? Object.keys(firstRow) : [];
    const values = rows.map((row) => columns.map((col) => Reflect.get(row, col)));
    if (options?.columnNames) {
      return Promise.resolve([columns, ...values] as T[]);
    }
    return Promise.resolve(values as T[]);
  }
}

export interface TestSqliteDb {
  readonly sqlite: DatabaseSync;
  readonly d1: D1Database;
  applyMigrations(): void;
  close(): void;
}

/**
 * In-memory SQLite database wrapped as a Cloudflare `D1Database` using Node 22's
 * built-in `node:sqlite`. Always enables `PRAGMA foreign_keys = ON`.
 */
export function createTestSqliteDb(options: { migrate?: boolean } = {}): TestSqliteDb {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');

  const d1 = {
    prepare(query: string) {
      return new SqliteD1PreparedStatement(sqlite, query);
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const results: D1Result<T>[] = [];
      for (const stmt of statements) {
        results.push(await stmt.all<T>());
      }
      return results;
    },
    exec(query: string): Promise<D1ExecResult> {
      sqlite.exec(query);
      return Promise.resolve({ count: 1, duration: 0 });
    },
  } as unknown as D1Database;

  const applyMigrations = () => {
    const files = readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    for (const file of files) {
      const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8');
      sqlite.exec('BEGIN;');
      try {
        sqlite.exec(sql);
        sqlite.exec('COMMIT;');
      } catch (err) {
        sqlite.exec('ROLLBACK;');
        throw err;
      }
    }
  };

  if (options.migrate !== false) {
    applyMigrations();
  }

  return {
    sqlite,
    d1,
    applyMigrations,
    close: () => {
      sqlite.close();
    },
  };
}
