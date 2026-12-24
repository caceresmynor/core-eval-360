import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { DEMO_TENANT, type SeedSummary } from '../src/domain/services/seed-service';
import { loadConfig } from '../src/infra/config';
import { createContainer } from '../src/infra/container';
import type { ErrorEnvelope, SuccessEnvelope } from '../src/shared/envelope';
import { createTestApp, FIXED_NOW, testEnv } from './helpers';
import { createTestSqliteDb, type TestSqliteDb } from './sqlite-d1';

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
      users: { created: 5, existing: 0 },
      competencies: { created: 2, existing: 0 },
      questions: { created: 4, existing: 0 },
      projects: { created: 1, existing: 0 },
      assignments: { created: 10, existing: 0 },
    });

    const second = await persistence.seedService.run();
    expect(second).toMatchObject({
      tenantSlug: DEMO_TENANT.slug,
      tenantId: first.tenantId,
      tenants: { created: 0, existing: 1 },
      users: { created: 0, existing: 5 },
      competencies: { created: 0, existing: 2 },
      questions: { created: 0, existing: 4 },
      projects: { created: 0, existing: 1 },
      assignments: { created: 0, existing: 10 },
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

    expect(users).toHaveLength(5);
    expect(users.every((u) => u.email.endsWith('@demo.example'))).toBe(true);
    expect(users.filter((u) => u.role === 'ADMIN')).toHaveLength(1);
    expect(users.filter((u) => u.role === 'MANAGER')).toHaveLength(1);
    expect(users.filter((u) => u.role === 'EMPLOYEE')).toHaveLength(3);

    expect(competencies).toHaveLength(2);
    expect(questions).toHaveLength(4);
    expect(questions.filter((q) => q.type === 'RATING')).toHaveLength(3);
    expect(questions.filter((q) => q.type === 'OPEN')).toHaveLength(1);

    expect(projects).toHaveLength(1);
    expect(assignments).toHaveLength(10);
    expect(assignments.every((a) => a.evaluatorId !== a.evaluateeId)).toBe(true);
  });

  it('returns 403 FORBIDDEN when DEMO_MODE is not enabled', async () => {
    const { app } = createTestApp();
    const res = await app.request('/api/dev/seed', { method: 'POST' }, testEnv({ DB: db.d1 }));
    const body = await res.json<ErrorEnvelope>();

    expect(res.status).toBe(403);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('FORBIDDEN');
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
    expect(body1.data.assignments).toEqual({ created: 10, existing: 0 });

    const res2 = await app.request('/api/dev/seed', { method: 'POST' }, env);
    const body2 = await res2.json<SuccessEnvelope<SeedSummary>>();
    expect(res2.status).toBe(200);
    expect(body2.data.assignments).toEqual({ created: 0, existing: 10 });
  });
});
