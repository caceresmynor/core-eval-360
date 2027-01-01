import { describe, expect, it } from 'vitest';

import {
  generateProdBootstrapSql,
  prodBootstrapInputSchema,
  slugifyTenantName,
} from '../scripts/generate-prod-bootstrap';
import { getAppEnv, isDemoMode, loadConfig } from '../src/infra/config';
import type { ErrorEnvelope, SuccessEnvelope } from '../src/shared/envelope';
import type { HealthResponse } from '../src/shared/types';
import { createTestApp, testEnv } from './helpers';
import { createTestSqliteDb } from './sqlite-d1';

describe('PROD-01: Environment separation, fail-closed DEMO_MODE & bootstrap SQL', () => {
  it('evaluates isDemoMode and getAppEnv strictly fail-closed', () => {
    expect(isDemoMode(undefined)).toBe(false);
    expect(isDemoMode({})).toBe(false);
    expect(isDemoMode({ DEMO_MODE: '' })).toBe(false);
    expect(isDemoMode({ DEMO_MODE: 'false' })).toBe(false);
    expect(isDemoMode({ DEMO_MODE: '1' })).toBe(false);
    expect(isDemoMode({ DEMO_MODE: 'TRUE' })).toBe(false);
    expect(isDemoMode({ DEMO_MODE: 'true' })).toBe(true);

    expect(getAppEnv(undefined)).toBe('production');
    expect(getAppEnv({})).toBe('production');
    expect(getAppEnv({ APP_ENV: 'staging-unknown' })).toBe('production');
    expect(getAppEnv({ APP_ENV: 'demo' })).toBe('demo');
    expect(getAppEnv({ APP_ENV: 'production' })).toBe('production');
    expect(getAppEnv({ APP_ENV: 'preview' })).toBe('preview');

    const cfgFallback = loadConfig({ DEMO_MODE: '1' });
    expect(cfgFallback.appEnv).toBe('production');
    expect(cfgFallback.demoMode).toBe(false);

    const cfgDemo = loadConfig({ APP_ENV: 'demo', DEMO_MODE: 'true' });
    expect(cfgDemo.appEnv).toBe('demo');
    expect(cfgDemo.demoMode).toBe(true);
  });

  it('blocks all demo endpoints with 403 DEMO_MODE_DISABLED and non-PII logs when DEMO_MODE is not "true"', async () => {
    const db = createTestSqliteDb({ migrate: true });
    try {
      const { app, logs } = createTestApp();
      const prodEnv = testEnv({ APP_ENV: 'production', DEMO_MODE: 'false', DB: db.d1 });

      const seedRes = await app.request('/api/dev/seed', { method: 'POST' }, prodEnv);
      expect(seedRes.status).toBe(403);
      expect((await seedRes.json<ErrorEnvelope>()).error.code).toBe('DEMO_MODE_DISABLED');

      const resetRes = await app.request('/api/dev/reset', { method: 'POST' }, prodEnv);
      expect(resetRes.status).toBe(403);
      expect((await resetRes.json<ErrorEnvelope>()).error.code).toBe('DEMO_MODE_DISABLED');

      const demoUsersRes = await app.request('/api/auth/demo-users', { method: 'GET' }, prodEnv);
      expect(demoUsersRes.status).toBe(403);
      expect((await demoUsersRes.json<ErrorEnvelope>()).error.code).toBe('DEMO_MODE_DISABLED');

      const blockedLogs = logs.filter((l) => l.entry['msg'] === 'demo.endpoint.blocked');
      expect(blockedLogs).toHaveLength(3);
      for (const entry of blockedLogs) {
        expect(entry.entry['appEnv']).toBe('production');
        expect(JSON.stringify(entry.entry)).not.toContain('email');
      }

      // Demo endpoints still work cleanly when DEMO_MODE === "true"
      const demoEnv = testEnv({ APP_ENV: 'demo', DEMO_MODE: 'true', DB: db.d1 });
      const okSeedRes = await app.request('/api/dev/seed', { method: 'POST' }, demoEnv);
      expect(okSeedRes.status).toBe(200);
      const okUsersRes = await app.request('/api/auth/demo-users', { method: 'GET' }, demoEnv);
      expect(okUsersRes.status).toBe(200);
    } finally {
      db.close();
    }
  });

  it('never leaks previewUrl or raw token from POST /api/auth/magic-link when DEMO_MODE is false', async () => {
    const db = createTestSqliteDb({ migrate: true });
    try {
      const { app } = createTestApp();
      await app.request(
        '/api/dev/seed',
        { method: 'POST' },
        testEnv({ APP_ENV: 'demo', DEMO_MODE: 'true', DB: db.d1 }),
      );

      const prodEnv = testEnv({
        APP_ENV: 'production',
        DEMO_MODE: 'false',
        EMAIL_MODE: 'preview',
        DB: db.d1,
      });

      const res = await app.request(
        '/api/auth/magic-link',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'admin@demo.example' }),
        },
        prodEnv,
      );

      expect(res.status).toBe(200);
      const body = await res.json<SuccessEnvelope<{ message: string; previewUrl?: string }>>();
      expect(body.success).toBe(true);
      expect(body.data.previewUrl).toBeUndefined();
      expect(JSON.stringify(body)).not.toContain('token=');
      expect(JSON.stringify(body)).not.toContain('/auth/verify');
    } finally {
      db.close();
    }
  });

  it('reports accurate appEnv and demoMode in GET /api/health', async () => {
    const { app } = createTestApp();

    const prodRes = await app.request(
      '/api/health',
      {},
      testEnv({ APP_ENV: 'production', DEMO_MODE: 'false' }),
    );
    expect(prodRes.status).toBe(200);
    const prodBody = await prodRes.json<HealthResponse>();
    expect(prodBody.appEnv).toBe('production');
    expect(prodBody.demoMode).toBe(false);

    const demoRes = await app.request('/api/health', {}, testEnv({ APP_ENV: 'demo', DEMO_MODE: 'true' }));
    expect(demoRes.status).toBe(200);
    const demoBody = await demoRes.json<HealthResponse>();
    expect(demoBody.appEnv).toBe('demo');
    expect(demoBody.demoMode).toBe(true);
  });

  it('generates valid idempotent bootstrap SQL, escapes single quotes, executes on SQLite, and rejects invalid emails', () => {
    expect(slugifyTenantName("O'Connor & Asociados S.A.")).toBe('o-connor-asociados-s-a');

    expect(() =>
      prodBootstrapInputSchema.parse({
        tenant: 'Consultora',
        email: 'not-an-email',
        name: 'Admin',
        badge: 'CR',
      }),
    ).toThrow();

    expect(() =>
      prodBootstrapInputSchema.parse({
        tenant: 'Consultora',
        email: 'admin@example.com',
        name: 'Admin',
        badge: 'TOO-LONG',
      }),
    ).toThrow();

    const sql = generateProdBootstrapSql(
      {
        tenant: "O'Connor Talent",
        email: 'ADMIN@EXAMPLE.COM',
        name: "Ana O'Connor",
        badge: 'oc',
        palette: 'emerald',
      },
      {
        tenantId: '11111111-1111-4111-8111-111111111111',
        userId: '22222222-2222-4222-8222-222222222222',
        nowMs: 1_760_000_000_000,
      },
    );

    expect(sql).not.toContain('--');
    expect(sql).toContain("O''Connor Talent");
    expect(sql).toContain("Ana O''Connor");
    expect(sql).toContain('admin@example.com');
    expect(sql).toContain('INSERT OR IGNORE INTO tenants');
    expect(sql).toContain('INSERT OR IGNORE INTO users');

    const db = createTestSqliteDb({ migrate: true });
    try {
      db.sqlite.exec(sql);
      db.sqlite.exec(sql);

      const tenantRow = db.sqlite
        .prepare('SELECT name, slug, branding_json FROM tenants WHERE id = ?')
        .get('11111111-1111-4111-8111-111111111111') as
        { name: string; slug: string; branding_json: string } | undefined;
      expect(tenantRow?.name).toBe("O'Connor Talent");
      expect(tenantRow?.slug).toBe('o-connor-talent');
      expect(JSON.parse(tenantRow?.branding_json ?? '{}')).toMatchObject({
        badgeText: 'OC',
        themePalette: 'emerald',
      });

      const userRow = db.sqlite
        .prepare('SELECT email, name, role, is_active, is_superadmin FROM users WHERE id = ?')
        .get('22222222-2222-4222-8222-222222222222') as
        { email: string; name: string; role: string; is_active: number; is_superadmin: number } | undefined;
      expect(userRow).toEqual({
        email: 'admin@example.com',
        name: "Ana O'Connor",
        role: 'ADMIN',
        is_active: 1,
        is_superadmin: 1,
      });
    } finally {
      db.close();
    }
  });
});
