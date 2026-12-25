import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

import { serve } from '@hono/node-server';
import { Hono } from 'hono';

import { createApp } from '../../api/app';
import { securityHeaders } from '../../api/middleware/security-headers';
import type { Bindings } from '../config';

const MIME_TYPES = new Map<string, string>([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'application/javascript; charset=utf-8'],
  ['.mjs', 'application/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.ico', 'image/x-icon'],
  ['.woff2', 'font/woff2'],
  ['.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ['.txt', 'text/plain; charset=utf-8'],
]);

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

class NodeSqliteD1Statement {
  private readonly sqlite: DatabaseSync;
  private readonly query: string;
  private readonly params: readonly unknown[];

  constructor(sqlite: DatabaseSync, query: string, params: readonly unknown[] = []) {
    this.sqlite = sqlite;
    this.query = query;
    this.params = params;
  }

  bind(...values: unknown[]): NodeSqliteD1Statement {
    return new NodeSqliteD1Statement(this.sqlite, this.query, values);
  }

  first<T = unknown>(colName?: string): Promise<T | null> {
    const row = this.sqlite.prepare(this.query).get(...toSqlParams(this.params)) as
      Record<string, unknown> | undefined;
    if (!row) return Promise.resolve(null);
    if (colName !== undefined) {
      return Promise.resolve((Reflect.get(row, colName) as T | undefined) ?? null);
    }
    return Promise.resolve(row as T);
  }

  all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const rows = this.sqlite.prepare(this.query).all(...toSqlParams(this.params)) as T[];
    return Promise.resolve({ results: rows, success: true, meta: makeMeta(rows.length) });
  }

  run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const info = this.sqlite.prepare(this.query).run(...toSqlParams(this.params));
    return Promise.resolve({
      results: [],
      success: true,
      meta: makeMeta(Number(info.changes), Number(info.lastInsertRowid)),
    });
  }

  raw<T = unknown[]>(options?: { columnNames?: boolean }): Promise<T[]> {
    const rows = this.sqlite.prepare(this.query).all(...toSqlParams(this.params)) as Record<
      string,
      unknown
    >[];
    if (rows.length === 0) return Promise.resolve([]);
    const columns = Object.keys(rows[0] ?? {});
    const values = rows.map((row) => columns.map((col) => Reflect.get(row, col)));
    if (options?.columnNames) {
      return Promise.resolve([columns, ...values] as T[]);
    }
    return Promise.resolve(values as T[]);
  }
}

export interface NodeSqliteHandle {
  readonly d1: D1Database;
  readonly close: () => void;
}

/**
 * Wraps Node.js 22's built-in `node:sqlite` behind the D1 interface so the
 * portable Hono + Drizzle stack can run locally or in Docker without Cloudflare.
 * For commercial AWS deployments, swap the Drizzle adapter to `node-postgres`
 * (see `docs/MIGRATION_AWS_PG.md`).
 */
export function createNodeSqliteD1(
  sqlitePath: string,
  options: { readonly migrationsDir?: string; readonly autoMigrate?: boolean } = {},
): NodeSqliteHandle {
  const sqlite = new DatabaseSync(sqlitePath);
  sqlite.exec('PRAGMA foreign_keys = ON;');

  if (options.autoMigrate !== false) {
    const migrationsDir = options.migrationsDir ?? resolve(process.cwd(), 'migrations');
    // Path is restricted to the fixed migrations directory.
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    if (existsSync(migrationsDir)) {
      const hasTenants = sqlite
        .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'tenants'")
        .get();
      if (!hasTenants) {
        // eslint-disable-next-line security/detect-non-literal-fs-filename
        const files = readdirSync(migrationsDir)
          .filter((f) => f.endsWith('.sql'))
          .sort();
        for (const file of files) {
          // eslint-disable-next-line security/detect-non-literal-fs-filename
          sqlite.exec(readFileSync(join(migrationsDir, file), 'utf8'));
        }
      }
    }
  }

  const d1 = {
    prepare(query: string) {
      return new NodeSqliteD1Statement(sqlite, query);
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

  return {
    d1,
    close: () => {
      sqlite.close();
    },
  };
}

export interface NodeRuntimeOptions {
  readonly bindings: Bindings;
  readonly clientDistDir?: string;
}

function resolveSafeStaticFile(baseDir: string, requestPath: string): string | null {
  const cleaned = requestPath.replace(/^\/+/, '');
  if (!cleaned || cleaned.includes('\0')) return null;
  const resolvedBase = resolve(baseDir);
  const candidate = resolve(resolvedBase, cleaned);
  if (!candidate.startsWith(`${resolvedBase}/`)) return null;
  // Candidate is strictly confined within resolvedBase (path traversal blocked above).
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  if (!existsSync(candidate)) return null;
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  if (!statSync(candidate).isFile()) return null;
  return candidate;
}

/**
 * Portable Node.js 22 HTTP server mounting the exact same hexagonal Hono API
 * (`createApp`) on `/api/*` and serving compiled SPA static assets from
 * `dist/client/` with SPA fallback to `index.html`.
 */
export function createNodeRuntimeApp(options: NodeRuntimeOptions): Hono {
  const apiApp = createApp();
  const clientDir = resolve(options.clientDistDir ?? join(process.cwd(), 'dist', 'client'));
  const indexHtmlPath = join(clientDir, 'index.html');

  const root = new Hono();

  // Delegate all /api/* requests to the exact same hexagonal Hono app.
  root.all('/api/*', (c) => apiApp.fetch(c.req.raw, options.bindings));

  // Apply strict security headers to static assets and SPA routes.
  root.use('*', securityHeaders());

  root.get('*', (c) => {
    const reqPath = new URL(c.req.url).pathname;
    const assetPath = resolveSafeStaticFile(clientDir, reqPath);
    if (assetPath) {
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      const bytes = readFileSync(assetPath);
      const mime = MIME_TYPES.get(extname(assetPath).toLowerCase()) ?? 'application/octet-stream';
      const isHashedAsset = reqPath.startsWith('/assets/');
      return new Response(bytes, {
        status: 200,
        headers: {
          'Content-Type': mime,
          'Cache-Control': isHashedAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
        },
      });
    }

    // eslint-disable-next-line security/detect-non-literal-fs-filename
    if (existsSync(indexHtmlPath)) {
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      const html = readFileSync(indexHtmlPath, 'utf8');
      return new Response(html, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache',
        },
      });
    }

    return c.text('SPA bundle not found. Run "pnpm build" before starting the Node runtime.', 404);
  });

  return root;
}

export function bindingsFromEnv(env: NodeJS.ProcessEnv, db?: D1Database): Bindings {
  return {
    APP_ENV: env['APP_ENV'] ?? 'production',
    LOG_LEVEL: env['LOG_LEVEL'] ?? 'info',
    DEMO_MODE: env['DEMO_MODE'] ?? 'false',
    EMAIL_MODE: env['EMAIL_MODE'] ?? 'preview',
    ...(env['APP_BASE_URL'] ? { APP_BASE_URL: env['APP_BASE_URL'] } : {}),
    ...(env['RESEND_API_KEY'] ? { RESEND_API_KEY: env['RESEND_API_KEY'] } : {}),
    ...(env['RESEND_FROM_EMAIL'] ? { RESEND_FROM_EMAIL: env['RESEND_FROM_EMAIL'] } : {}),
    ...(env['EMAIL_FROM'] ? { EMAIL_FROM: env['EMAIL_FROM'] } : {}),
    ...(db ? { DB: db } : {}),
  };
}

export function startNodeServer() {
  const port = Number(process.env['PORT'] ?? '8080');
  const hostname = process.env['HOST'] ?? '0.0.0.0';
  const sqlitePath = process.env['SQLITE_PATH'] ?? ':memory:';
  const autoMigrate = process.env['AUTO_MIGRATE'] !== 'false';

  const dbHandle = createNodeSqliteD1(sqlitePath, { autoMigrate });
  const bindings = bindingsFromEnv(process.env, dbHandle.d1);
  const app = createNodeRuntimeApp({ bindings });

  const server = serve({
    fetch: app.fetch,
    port,
    hostname,
  });

  const shutdown = () => {
    server.close();
    dbHandle.close();
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  process.stdout.write(
    `${JSON.stringify({
      level: 'info',
      msg: 'node.runtime.started',
      port,
      hostname,
      timestamp: new Date().toISOString(),
    })}\n`,
  );

  return { server, close: shutdown };
}

const isDirectEntry =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectEntry) {
  startNodeServer();
}
