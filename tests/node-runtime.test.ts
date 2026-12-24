import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { bindingsFromEnv, createNodeRuntimeApp, createNodeSqliteD1 } from '../src/infra/runtime/node-server';
import { APP_VERSION, SERVICE_NAME } from '../src/shared/constants';
import type { HealthResponse } from '../src/shared/types';

describe('INF-02: Portable Node.js 22 runtime adapter', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('mounts the exact same Hono API (/api/health) and serves SPA fallback with security headers', async () => {
    const clientDir = mkdtempSync(join(tmpdir(), 'ce360-node-runtime-'));
    tempDirs.push(clientDir);
    writeFileSync(join(clientDir, 'index.html'), '<!doctype html><html><body>SPA OK</body></html>');

    const dbHandle = createNodeSqliteD1(':memory:', { autoMigrate: true });
    try {
      const bindings = bindingsFromEnv(
        { APP_ENV: 'production', LOG_LEVEL: 'info', DEMO_MODE: 'false', EMAIL_MODE: 'preview' },
        dbHandle.d1,
      );
      const app = createNodeRuntimeApp({ bindings, clientDistDir: clientDir });

      // 1. API healthcheck via same Hono app
      const healthRes = await app.request('/api/health');
      expect(healthRes.status).toBe(200);
      const health = await healthRes.json<HealthResponse>();
      expect(health).toMatchObject({
        status: 'ok',
        service: SERVICE_NAME,
        version: APP_VERSION,
        dbBound: true,
        dbConnected: true,
        schemaReady: true,
      });

      // 2. SPA route fallback returns index.html + strict security headers
      const spaRes = await app.request('/evaluations');
      expect(spaRes.status).toBe(200);
      expect(spaRes.headers.get('content-type')).toContain('text/html');
      expect(spaRes.headers.get('x-content-type-options')).toBe('nosniff');
      expect(spaRes.headers.get('x-frame-options')).toBe('DENY');
      expect(await spaRes.text()).toContain('SPA OK');
    } finally {
      dbHandle.close();
    }
  });
});
