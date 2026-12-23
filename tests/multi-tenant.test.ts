import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createContainer } from '../src/infra/container';
import { loadConfig } from '../src/infra/config';
import { createTestSqliteDb, type TestSqliteDb } from './sqlite-d1';

const NOW = Date.UTC(2026, 0, 15, 12, 0, 0);

describe('Multi-Tenant Zero-Trust isolation in D1 repositories', () => {
  let db: TestSqliteDb;

  beforeEach(() => {
    db = createTestSqliteDb({ migrate: true });
  });

  afterEach(() => {
    db.close();
  });

  it('prevents Tenant B from reading, listing, updating or deleting Tenant A resources', async () => {
    const config = loadConfig({ APP_ENV: 'test', LOG_LEVEL: 'error', DB: db.d1 });
    const container = createContainer(config, { clock: { now: () => NOW } });
    const repos = container.persistence?.repositories;
    expect(repos).toBeDefined();
    if (!repos) return;

    const tenantA = await repos.tenants.create({ id: 'tenant-a', name: 'Org A', slug: 'org-a', now: NOW });
    const tenantB = await repos.tenants.create({ id: 'tenant-b', name: 'Org B', slug: 'org-b', now: NOW });

    const userA1 = await repos.users.create({
      id: 'user-a1',
      tenantId: tenantA.id,
      email: 'alice@orga.example',
      name: 'Alice',
      role: 'MANAGER',
      now: NOW,
    });
    const userA2 = await repos.users.create({
      id: 'user-a2',
      tenantId: tenantA.id,
      email: 'bob@orga.example',
      name: 'Bob',
      role: 'EMPLOYEE',
      now: NOW,
    });
    const compA = await repos.competencies.create({
      id: 'comp-a',
      tenantId: tenantA.id,
      name: 'Liderazgo',
      now: NOW,
    });
    const questionA = await repos.questions.create({
      id: 'q-a',
      tenantId: tenantA.id,
      competencyId: compA.id,
      prompt: 'Comunica con claridad',
      type: 'RATING',
      now: NOW,
    });
    const projectA = await repos.projects.create({
      id: 'proj-a',
      tenantId: tenantA.id,
      name: 'Evaluación A',
      now: NOW,
    });
    const assignmentA = await repos.assignments.create({
      id: 'asgn-a',
      tenantId: tenantA.id,
      projectId: projectA.id,
      evaluatorId: userA1.id,
      evaluateeId: userA2.id,
      relationship: 'MANAGER',
      now: NOW,
    });
    const answerA = await repos.answers.upsert({
      id: 'ans-a',
      tenantId: tenantA.id,
      assignmentId: assignmentA.id,
      questionId: questionA.id,
      ratingValue: 6,
      now: NOW,
    });
    const sessionA = await repos.sessions.create({
      id: 'sess-a',
      tenantId: tenantA.id,
      userId: userA1.id,
      tokenHash: 'hash-session-a',
      expiresAt: NOW + 60_000,
      now: NOW,
    });
    await repos.auditLogs.append({
      id: 'audit-a',
      tenantId: tenantA.id,
      actorUserId: userA1.id,
      action: 'project.created',
      resourceType: 'project',
      resourceId: projectA.id,
      now: NOW,
    });

    // Tenant B must see nothing from Tenant A
    expect(await repos.users.findById(tenantB.id, userA1.id)).toBeNull();
    expect(await repos.users.findByEmail(tenantB.id, userA1.email)).toBeNull();
    expect(await repos.users.listByTenant(tenantB.id)).toEqual([]);
    expect(await repos.users.updateRole(tenantB.id, userA1.id, 'ADMIN', NOW + 1)).toBeNull();
    expect(await repos.users.deactivate(tenantB.id, userA1.id, NOW + 1)).toBe(false);

    expect(await repos.competencies.findById(tenantB.id, compA.id)).toBeNull();
    expect(await repos.competencies.listByTenant(tenantB.id)).toEqual([]);
    expect(await repos.competencies.delete(tenantB.id, compA.id)).toBe(false);

    expect(await repos.questions.findById(tenantB.id, questionA.id)).toBeNull();
    expect(await repos.questions.listByTenant(tenantB.id)).toEqual([]);
    expect(await repos.questions.delete(tenantB.id, questionA.id)).toBe(false);

    expect(await repos.projects.findById(tenantB.id, projectA.id)).toBeNull();
    expect(await repos.projects.listByTenant(tenantB.id)).toEqual([]);
    expect(await repos.projects.updateStatus(tenantB.id, projectA.id, 'CLOSED', NOW + 1)).toBeNull();
    expect(await repos.projects.delete(tenantB.id, projectA.id)).toBe(false);

    expect(await repos.assignments.findById(tenantB.id, assignmentA.id)).toBeNull();
    expect(await repos.assignments.listByProject(tenantB.id, projectA.id)).toEqual([]);
    expect(await repos.assignments.listByEvaluator(tenantB.id, userA1.id)).toEqual([]);
    expect(await repos.assignments.markCompleted(tenantB.id, assignmentA.id, NOW + 1)).toBeNull();
    expect(await repos.assignments.delete(tenantB.id, assignmentA.id)).toBe(false);

    expect(await repos.answers.findById(tenantB.id, answerA.id)).toBeNull();
    expect(await repos.answers.listByAssignment(tenantB.id, assignmentA.id)).toEqual([]);
    expect(await repos.answers.deleteByAssignment(tenantB.id, assignmentA.id)).toBe(0);

    expect(await repos.sessions.listByUser(tenantB.id, userA1.id)).toEqual([]);
    expect(await repos.sessions.revoke(tenantB.id, sessionA.id, NOW + 1)).toBe(false);
    expect(await repos.auditLogs.listByTenant(tenantB.id)).toEqual([]);

    // Tenant A data remains intact
    expect(await repos.users.findById(tenantA.id, userA1.id)).not.toBeNull();
    expect(await repos.projects.findById(tenantA.id, projectA.id)).toMatchObject({ status: 'ACTIVE' });
    expect(await repos.assignments.findById(tenantA.id, assignmentA.id)).toMatchObject({ status: 'PENDING' });
    expect(await repos.answers.listByAssignment(tenantA.id, assignmentA.id)).toHaveLength(1);
  });
});
