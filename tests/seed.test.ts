import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { DEMO_TENANT, type ResetDemoSummary, type SeedSummary } from '../src/domain/services/seed-service';
import { loadConfig, type Bindings } from '../src/infra/config';
import { createContainer } from '../src/infra/container';
import { AUTH } from '../src/shared/constants';
import type { ErrorEnvelope, SuccessEnvelope } from '../src/shared/envelope';
import { createTestApp, FIXED_NOW, testEnv } from './helpers';
import { createTestSqliteDb, type TestSqliteDb } from './sqlite-d1';

async function loginAs(
  app: ReturnType<typeof createTestApp>['app'],
  env: Bindings,
  email: string,
): Promise<string> {
  const reqRes = await app.request(
    '/api/auth/magic-link',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    },
    env,
  );
  const reqBody = await reqRes.json<SuccessEnvelope<{ previewUrl?: string }>>();
  const token = new URL(reqBody.data.previewUrl ?? '').searchParams.get('token') ?? '';

  const verifyRes = await app.request(
    '/api/auth/verify',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    },
    env,
  );
  const setCookie = verifyRes.headers.get('set-cookie') ?? '';
  const match = /ce360_session=([^;]+)/.exec(setCookie);
  return match?.[1] ? `${AUTH.sessionCookieName}=${match[1]}` : '';
}

describe('SeedService (DB-02) & POST /api/dev/seed', () => {
  let db: TestSqliteDb;

  beforeEach(() => {
    db = createTestSqliteDb({ migrate: true });
  });

  afterEach(() => {
    db.close();
  });

  it('is strictly idempotent across consecutive runs and enforces zero self-assignments', async () => {
    const config = loadConfig({ APP_ENV: 'test', LOG_LEVEL: 'error', DEMO_MODE: 'true', DB: db.d1 });
    const container = createContainer(config, { clock: { now: () => FIXED_NOW } });
    const persistence = container.persistence;
    expect(persistence).not.toBeNull();
    if (!persistence) return;

    const first = await persistence.seedService.run();
    expect(first).toMatchObject({
      tenantSlug: DEMO_TENANT.slug,
      tenants: { created: 1, existing: 0 },
      users: { created: 6, existing: 0 },
      competencies: { created: 5, existing: 0 },
      questions: { created: 12, existing: 0 },
      projects: { created: 1, existing: 0 },
      assignments: { created: 15, existing: 0 },
    });

    const second = await persistence.seedService.run();
    expect(second).toMatchObject({
      tenantSlug: DEMO_TENANT.slug,
      tenantId: first.tenantId,
      tenants: { created: 0, existing: 1 },
      users: { created: 0, existing: 6 },
      competencies: { created: 0, existing: 5 },
      questions: { created: 0, existing: 12 },
      projects: { created: 0, existing: 1 },
      assignments: { created: 0, existing: 15 },
    });

    const { repositories } = persistence;
    const users = await repositories.users.listByTenant(first.tenantId);
    const competencies = await repositories.competencies.listByTenant(first.tenantId);
    const questions = await repositories.questions.listByTenant(first.tenantId);
    const projects = await repositories.projects.listByTenant(first.tenantId);
    const project = projects[0];
    expect(project).toBeDefined();
    const assignments = project
      ? await repositories.assignments.listByProject(first.tenantId, project.id)
      : [];

    expect(users).toHaveLength(6);
    expect(users.every((u) => u.email.endsWith('@demo.example') || u.email.endsWith('@whatsapp.local'))).toBe(
      true,
    );
    expect(users.filter((u) => u.whatsappOnly)).toHaveLength(1);
    expect(users.filter((u) => u.role === 'ADMIN')).toHaveLength(1);
    expect(users.filter((u) => u.role === 'MANAGER')).toHaveLength(1);
    expect(users.filter((u) => u.role === 'EMPLOYEE')).toHaveLength(4);

    expect(competencies).toHaveLength(5);
    expect(questions).toHaveLength(12);
    expect(questions.filter((q) => q.type === 'RATING')).toHaveLength(10);
    expect(questions.filter((q) => q.type === 'OPEN')).toHaveLength(2);

    expect(projects).toHaveLength(1);
    expect(assignments).toHaveLength(15);
    expect(
      assignments.every((a) =>
        a.relationship === 'SELF' ? a.evaluatorId === a.evaluateeId : a.evaluatorId !== a.evaluateeId,
      ),
    ).toBe(true);
    expect(assignments.filter((a) => a.relationship === 'SELF')).toHaveLength(3);
    expect(assignments.filter((a) => a.status === 'COMPLETED')).toHaveLength(9);
    expect(assignments.filter((a) => a.status === 'PENDING')).toHaveLength(6);

    const completedIds = assignments.filter((a) => a.status === 'COMPLETED').map((a) => a.id);
    const seededAnswers = await repositories.answers.listByAssignmentIds(first.tenantId, completedIds);
    expect(seededAnswers).toHaveLength(9 * 12);
  });

  it('returns 403 DEMO_MODE_DISABLED when DEMO_MODE is not enabled', async () => {
    const { app } = createTestApp();
    const res = await app.request('/api/dev/seed', { method: 'POST' }, testEnv({ DB: db.d1 }));
    const body = await res.json<ErrorEnvelope>();

    expect(res.status).toBe(403);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('DEMO_MODE_DISABLED');
  });

  it('returns 409 CONFLICT when DEMO_MODE is true but schema is not migrated', async () => {
    const emptyDb = createTestSqliteDb({ migrate: false });
    try {
      const { app } = createTestApp();
      const res = await app.request(
        '/api/dev/seed',
        { method: 'POST' },
        testEnv({ DEMO_MODE: 'true', DB: emptyDb.d1 }),
      );
      const body = await res.json<ErrorEnvelope>();

      expect(res.status).toBe(409);
      expect(body.error.code).toBe('CONFLICT');
    } finally {
      emptyDb.close();
    }
  });

  it('seeds via HTTP POST /api/dev/seed when DEMO_MODE === "true"', async () => {
    const { app } = createTestApp();
    const env = testEnv({ DEMO_MODE: 'true', DB: db.d1 });

    const res1 = await app.request('/api/dev/seed', { method: 'POST' }, env);
    const body1 = await res1.json<SuccessEnvelope<SeedSummary>>();
    expect(res1.status).toBe(200);
    expect(body1.success).toBe(true);
    expect(body1.data.assignments).toEqual({ created: 15, existing: 0 });

    const res2 = await app.request('/api/dev/seed', { method: 'POST' }, env);
    const body2 = await res2.json<SuccessEnvelope<SeedSummary>>();
    expect(res2.status).toBe(200);
    expect(body2.data.assignments).toEqual({ created: 0, existing: 15 });
  });
});

describe('POST /api/dev/reset (DEMO-01)', () => {
  let db: TestSqliteDb;

  beforeEach(() => {
    db = createTestSqliteDb({ migrate: true });
  });

  afterEach(() => {
    db.close();
  });

  it('returns 403 DEMO_MODE_DISABLED when DEMO_MODE is not enabled', async () => {
    const { app } = createTestApp();
    const res = await app.request('/api/dev/reset', { method: 'POST' }, testEnv({ DB: db.d1 }));
    const body = await res.json<ErrorEnvelope>();

    expect(res.status).toBe(403);
    expect(body.error.code).toBe('DEMO_MODE_DISABLED');
  });

  it('returns 401 when unauthenticated and 403 for MANAGER and EMPLOYEE roles', async () => {
    const { app } = createTestApp();
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    await app.request('/api/dev/seed', { method: 'POST' }, env);

    const unauthRes = await app.request('/api/dev/reset', { method: 'POST' }, env);
    expect(unauthRes.status).toBe(401);

    const managerCookie = await loginAs(app, env, 'manager@demo.example');
    const managerRes = await app.request(
      '/api/dev/reset',
      { method: 'POST', headers: { Cookie: managerCookie } },
      env,
    );
    expect(managerRes.status).toBe(403);

    const employeeCookie = await loginAs(app, env, 'employee1@demo.example');
    const employeeRes = await app.request(
      '/api/dev/reset',
      { method: 'POST', headers: { Cookie: employeeCookie } },
      env,
    );
    expect(employeeRes.status).toBe(403);
  });

  it('wipes demo tenant data, clears session cookie, empties demo-users, and allows re-seeding', async () => {
    const { app } = createTestApp();
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    const seedRes = await app.request('/api/dev/seed', { method: 'POST' }, env);
    expect(seedRes.status).toBe(200);

    const adminCookie = await loginAs(app, env, 'admin@demo.example');

    const resetRes = await app.request(
      '/api/dev/reset',
      { method: 'POST', headers: { Cookie: adminCookie } },
      env,
    );
    expect(resetRes.status).toBe(200);
    const resetBody = await resetRes.json<SuccessEnvelope<ResetDemoSummary>>();
    expect(resetBody.data).toEqual({
      success: true,
      reset: true,
      tenantSlug: DEMO_TENANT.slug,
    });

    // Session cookie must be cleared
    const setCookie = resetRes.headers.get('set-cookie') ?? '';
    expect(setCookie).toContain(`${AUTH.sessionCookieName}=;`);
    expect(setCookie).toContain('Max-Age=0');

    // Old session is no longer valid
    const meRes = await app.request('/api/auth/me', { headers: { Cookie: adminCookie } }, env);
    expect(meRes.status).toBe(401);

    // demo-users must return empty list
    const demoUsersRes = await app.request('/api/auth/demo-users', {}, env);
    expect(demoUsersRes.status).toBe(200);
    const demoUsersBody = await demoUsersRes.json<SuccessEnvelope<{ users: unknown[] }>>();
    expect(demoUsersBody.data.users).toEqual([]);

    // Re-seeding immediately recreates all demo records
    const reseedRes = await app.request('/api/dev/seed', { method: 'POST' }, env);
    expect(reseedRes.status).toBe(200);
    const reseedBody = await reseedRes.json<SuccessEnvelope<SeedSummary>>();
    expect(reseedBody.data).toMatchObject({
      tenantSlug: DEMO_TENANT.slug,
      tenants: { created: 1, existing: 0 },
      users: { created: 6, existing: 0 },
      competencies: { created: 5, existing: 0 },
      questions: { created: 12, existing: 0 },
      projects: { created: 1, existing: 0 },
      assignments: { created: 15, existing: 0 },
    });
  });
});
