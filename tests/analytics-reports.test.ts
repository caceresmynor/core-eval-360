import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  classifyBand,
  classifyConsensus,
  computeIndividualReport,
  computeOrganizationalReport,
  computePopulationStdDev,
  type AnalyticsEngineInput,
  type IndividualAnalyticsReport,
  type ProjectAnalyticsReport,
} from '../src/domain/services/analytics-engine';
import type { Bindings } from '../src/infra/config';
import { AUTH } from '../src/shared/constants';
import type { Answer, Assignment, Competency, Project, Question, User } from '../src/shared/entities';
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

function makeUser(id: string, name: string, email: string): User {
  return {
    id,
    tenantId: 't1',
    email,
    name,
    phone: null,
    role: 'EMPLOYEE',
    passwordHash: null,
    isActive: true,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  };
}

function makeCompetency(id: string, name: string, displayOrder: number): Competency {
  return {
    id,
    tenantId: 't1',
    projectId: null,
    name,
    description: null,
    displayOrder,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  };
}

function makeQuestion(
  id: string,
  competencyId: string,
  prompt: string,
  type: 'RATING' | 'OPEN',
  displayOrder: number,
): Question {
  return {
    id,
    tenantId: 't1',
    competencyId,
    behaviorId: null,
    prompt,
    type,
    scaleMin: 1,
    scaleMax: 7,
    targetScore: null,
    isRequired: true,
    displayOrder,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  };
}

function makeAssignment(
  id: string,
  evaluatorId: string,
  evaluateeId: string,
  relationship: Assignment['relationship'],
  status: Assignment['status'] = 'COMPLETED',
): Assignment {
  return {
    id,
    tenantId: 't1',
    projectId: 'p1',
    evaluatorId,
    evaluateeId,
    relationship,
    status,
    completedAt: status === 'COMPLETED' ? FIXED_NOW : null,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  };
}

function makeAnswer(
  id: string,
  assignmentId: string,
  questionId: string,
  ratingValue: number | null,
  textValue: string | null = null,
): Answer {
  return {
    id,
    tenantId: 't1',
    assignmentId,
    questionId,
    ratingValue,
    textValue,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  };
}

describe('REP-01: Pure Psychometric Analytics Engine (unit)', () => {
  const project: Pick<Project, 'id' | 'name' | 'status'> = {
    id: 'p1',
    name: 'Ciclo 360° 2026',
    status: 'ACTIVE',
  };

  it('computes exact means, balancedMean, population sigma, consensus, bands, deltas, and percentiles', () => {
    expect(computePopulationStdDev([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.0, 5);
    expect(classifyConsensus(0.75)).toBe('HIGH');
    expect(classifyConsensus(0.76)).toBe('MODERATE');
    expect(classifyConsensus(1.49)).toBe('MODERATE');
    expect(classifyConsensus(1.5)).toBe('POLARIZED');
    expect(classifyBand(6.0, 1, 7)).toBe('OUTSTANDING');
    expect(classifyBand(5.0, 1, 7)).toBe('SOLID');
    expect(classifyBand(4.0, 1, 7)).toBe('DEVELOPING');
    expect(classifyBand(2.5, 1, 7)).toBe('PRIORITY');

    const eval1 = makeUser('u-eval1', 'Evaluado Uno', 'u1@example.test');
    const eval2 = makeUser('u-eval2', 'Evaluado Dos', 'u2@example.test');
    const users = [
      eval1,
      eval2,
      makeUser('u-mgr', 'Jefe', 'mgr@example.test'),
      makeUser('u-p1', 'Par 1', 'p1@example.test'),
      makeUser('u-p2', 'Par 2', 'p2@example.test'),
      makeUser('u-p3', 'Par 3', 'p3@example.test'),
    ];
    const competencies = [
      makeCompetency('c1', 'Liderazgo', 1),
      makeCompetency('c2', 'Comunicación', 2),
      makeCompetency('c3', 'Ejecución', 3),
    ];
    const questions = [
      makeQuestion('q1', 'c1', 'Pregunta Liderazgo', 'RATING', 1),
      makeQuestion('q2', 'c2', 'Pregunta Comunicación', 'RATING', 2),
      makeQuestion('q3', 'c3', 'Pregunta Ejecución', 'RATING', 3),
    ];

    // u-eval1: 1 MANAGER gives [7, 7, 7] (mean 7); 3 PEERs give [3, 3, 3] (mean 3)
    // Simple overall mean = (7*3 + 3*9)/12 = 48/12 = 4.00
    // Balanced mean (equal weight MANAGER & PEER) = (7 + 3) / 2 = 5.00
    // u-eval2: 1 MANAGER gives [6, 6, 6] (mean 6.00)
    const assignments = [
      makeAssignment('a1', 'u-mgr', 'u-eval1', 'MANAGER'),
      makeAssignment('a2', 'u-p1', 'u-eval1', 'PEER'),
      makeAssignment('a3', 'u-p2', 'u-eval1', 'PEER'),
      makeAssignment('a4', 'u-p3', 'u-eval1', 'PEER'),
      makeAssignment('a5', 'u-mgr', 'u-eval2', 'MANAGER'),
      makeAssignment('a6', 'u-p1', 'u-eval2', 'PEER', 'PENDING'),
    ];
    const answers = [
      makeAnswer('ans1', 'a1', 'q1', 7),
      makeAnswer('ans2', 'a1', 'q2', 7),
      makeAnswer('ans3', 'a1', 'q3', 7),
      makeAnswer('ans4', 'a2', 'q1', 3),
      makeAnswer('ans5', 'a2', 'q2', 3),
      makeAnswer('ans6', 'a2', 'q3', 3),
      makeAnswer('ans7', 'a3', 'q1', 3),
      makeAnswer('ans8', 'a3', 'q2', 3),
      makeAnswer('ans9', 'a3', 'q3', 3),
      makeAnswer('ans10', 'a4', 'q1', 3),
      makeAnswer('ans11', 'a4', 'q2', 3),
      makeAnswer('ans12', 'a4', 'q3', 3),
      makeAnswer('ans13', 'a5', 'q1', 6),
      makeAnswer('ans14', 'a5', 'q2', 6),
      makeAnswer('ans15', 'a5', 'q3', 6),
    ];

    const input: AnalyticsEngineInput = {
      project,
      tenantName: 'Org Test',
      competencies,
      questions,
      assignments,
      answers,
      users,
      anonymityThreshold: 3,
      generatedAt: FIXED_NOW,
    };

    const org = computeOrganizationalReport(input);
    expect(org.completedAssignments).toBe(5);
    expect(org.totalAssignments).toBe(6);
    expect(org.participationRate).toBe(83.3);
    // Org ratings: 3*7 + 9*3 + 3*6 = 21 + 27 + 18 = 66 / 15 = 4.40
    expect(org.orgOverallMean).toBe(4.4);
    expect(org.evaluatedCount).toBe(2);

    const ind1 = computeIndividualReport(input, eval1);
    expect(ind1.overallMean).toBe(4);
    expect(ind1.balancedMean).toBe(5);
    // Default weights 50/30/20 renormalized for 270° (missing DIRECT_REPORT -> MANAGER 50/70, PEER 20/70):
    // weightedMean = (50/70)*7 + (20/70)*3 = 41/7 = 5.86; orgDelta = 5.86 - 4.40 = +1.46
    expect(ind1.weightedMean).toBe(5.86);
    expect(ind1.evaluationScope).toBe('270');
    expect(ind1.orgMean).toBe(4.4);
    expect(ind1.orgDelta).toBe(1.46);
    expect(ind1.percentile).toBe(0); // Lower than u-eval2 (6.00)
    expect(ind1.overallStdDev).toBeCloseTo(Math.sqrt(3), 2); // 1.73 -> POLARIZED
    expect(ind1.consensusLevel).toBe('POLARIZED');
    expect(ind1.anonymityApplied).toBe(false); // 1 MANAGER (>=1) and 3 PEER (>=3)

    // Perspective divergence: MANAGER (7) > PEER (3) => UPWARD_BIAS (+4.0)
    expect(ind1.perspectiveAlerts).toHaveLength(3);
    expect(ind1.perspectiveAlerts[0]).toMatchObject({
      type: 'UPWARD_BIAS',
      managerMean: 7,
      teamMean: 3,
      delta: 4,
    });

    const ind2 = computeIndividualReport(input, eval2);
    expect(ind2.overallMean).toBe(6);
    expect(ind2.percentile).toBe(100);
  });

  it('computes global consensus as the average of intra-competency sigmas (HIGH when every sigma <= 0.75)', () => {
    const target = makeUser('u-t', 'Persona', 't@example.test');
    const e1 = makeUser('u-e1', 'Eval 1', 'e1@example.test');
    const e2 = makeUser('u-e2', 'Eval 2', 'e2@example.test');
    const competencies = [
      makeCompetency('c1', 'Uno', 1),
      makeCompetency('c2', 'Dos', 2),
      makeCompetency('c3', 'Tres', 3),
    ];
    const questions = [
      makeQuestion('q1', 'c1', 'P1', 'RATING', 1),
      makeQuestion('q2', 'c2', 'P2', 'RATING', 2),
      makeQuestion('q3', 'c3', 'P3', 'RATING', 3),
    ];
    const assignments = [
      makeAssignment('a1', 'u-e1', 'u-t', 'PEER'),
      makeAssignment('a2', 'u-e2', 'u-t', 'PEER'),
    ];
    // Per competency: [x, x+1] => sigma 0.50 each; means differ widely (2.5, 4.5, 6.5).
    const answers = [
      makeAnswer('n1', 'a1', 'q1', 2),
      makeAnswer('n2', 'a2', 'q1', 3),
      makeAnswer('n3', 'a1', 'q2', 4),
      makeAnswer('n4', 'a2', 'q2', 5),
      makeAnswer('n5', 'a1', 'q3', 6),
      makeAnswer('n6', 'a2', 'q3', 7),
    ];
    const input: AnalyticsEngineInput = {
      project,
      tenantName: 'Org Test',
      competencies,
      questions,
      assignments,
      answers,
      users: [target, e1, e2],
      anonymityThreshold: 1,
      generatedAt: FIXED_NOW,
    };
    const ind = computeIndividualReport(input, target);
    for (const c of ind.competencies) expect(c.stdDev).toBe(0.5);
    expect(ind.overallStdDev).toBe(0.5);
    expect(ind.consensusLevel).toBe('HIGH');
    const org = computeOrganizationalReport(input);
    expect(org.orgStdDev).toBe(0.5);
    expect(org.orgConsensusLevel).toBe('HIGH');
  });

  it('enforces k-Anonymity merging into OTHER, full suppression, and detects HIDDEN_TALENT', () => {
    const evaluatee = makeUser('u-target', 'Persona Objetivo', 'target@example.test');
    const users = [evaluatee];
    const competencies = [makeCompetency('c1', 'Colaboración', 1)];
    const questions = [
      makeQuestion('q1', 'c1', 'Pregunta 1', 'RATING', 1),
      makeQuestion('q-open', 'c1', 'Comentarios', 'OPEN', 2),
    ];

    // 1 MANAGER (score 3), 2 PEER (scores 6, 6), 1 DIRECT_REPORT (score 6)
    const assignments = [
      makeAssignment('a-mgr', 'm1', 'u-target', 'MANAGER'),
      makeAssignment('a-p1', 'p1', 'u-target', 'PEER'),
      makeAssignment('a-p2', 'p2', 'u-target', 'PEER'),
      makeAssignment('a-dr1', 'd1', 'u-target', 'DIRECT_REPORT'),
    ];
    const answers = [
      makeAnswer('r1', 'a-mgr', 'q1', 3),
      makeAnswer('r2', 'a-p1', 'q1', 6),
      makeAnswer('r3', 'a-p2', 'q1', 6),
      makeAnswer('r4', 'a-dr1', 'q1', 6),
      makeAnswer('o1', 'a-mgr', 'q-open', null, 'Comentario A'),
      makeAnswer('o2', 'a-p1', 'q-open', null, 'Comentario B'),
      makeAnswer('o3', 'a-dr1', 'q-open', null, 'Comentario C'),
    ];

    const baseInput: AnalyticsEngineInput = {
      project,
      tenantName: 'Org Test',
      competencies,
      questions,
      assignments,
      answers,
      users,
      generatedAt: FIXED_NOW,
    };

    // k = 3: PEER (2) + DIRECT_REPORT (1) merge into OTHER (3 >= 3)
    const reportK3 = computeIndividualReport({ ...baseInput, anonymityThreshold: 3 }, evaluatee);
    expect(reportK3.anonymityApplied).toBe(true);
    expect(reportK3.relationGroups.map((g) => g.relation)).toEqual(['MANAGER', 'OTHER']);
    expect(reportK3.relationGroups.find((g) => g.relation === 'OTHER')?.evaluatorCount).toBe(3);
    // MANAGER (3) vs OTHER (6) => HIDDEN_TALENT (-3.0)
    expect(reportK3.perspectiveAlerts).toHaveLength(1);
    expect(reportK3.perspectiveAlerts[0]).toMatchObject({
      type: 'HIDDEN_TALENT',
      managerMean: 3,
      teamMean: 6,
      delta: -3,
    });

    // k = 2: PEER (2 >= 2) stays separate, DIRECT_REPORT (1 < 2) pooled into OTHER (1 < 2) => suppressed!
    const reportK2 = computeIndividualReport({ ...baseInput, anonymityThreshold: 2 }, evaluatee);
    expect(reportK2.anonymityApplied).toBe(true);
    expect(reportK2.relationGroups.map((g) => g.relation)).toEqual(['MANAGER', 'PEER']);

    // k = 1: all 3 groups individually visible, anonymityApplied = false
    const reportK1 = computeIndividualReport({ ...baseInput, anonymityThreshold: 1 }, evaluatee);
    expect(reportK1.anonymityApplied).toBe(false);
    expect(reportK1.relationGroups.map((g) => g.relation)).toEqual(['MANAGER', 'PEER', 'DIRECT_REPORT']);

    // Qualitative comments are anonymized (no evaluator IDs/dates) and deterministically hash-ordered
    const reverseOrderInput: AnalyticsEngineInput = {
      ...baseInput,
      assignments: [...assignments].reverse(),
      answers: [...answers].reverse(),
      anonymityThreshold: 3,
    };
    const reportReversed = computeIndividualReport(reverseOrderInput, evaluatee);
    expect(reportReversed.qualitativeFeedback[0]?.comments).toEqual(
      reportK3.qualitativeFeedback[0]?.comments,
    );
    expect(JSON.stringify(reportK3.qualitativeFeedback)).not.toContain('a-mgr');
  });

  it('handles edge cases gracefully: 0 completed assignments and evaluatee with no answers', () => {
    const evaluatee = makeUser('u-empty', 'Sin Respuestas', 'empty@example.test');
    const input: AnalyticsEngineInput = {
      project,
      tenantName: 'Org Test',
      competencies: [makeCompetency('c1', 'Única Competencia', 1)],
      questions: [makeQuestion('q1', 'c1', 'Pregunta 1', 'RATING', 1)],
      assignments: [makeAssignment('a1', 'u-other', 'u-empty', 'PEER', 'PENDING')],
      answers: [],
      users: [evaluatee],
      anonymityThreshold: 3,
      generatedAt: FIXED_NOW,
    };

    const org = computeOrganizationalReport(input);
    expect(org.completedAssignments).toBe(0);
    expect(org.participationRate).toBe(0);
    expect(org.orgOverallMean).toBeNull();
    expect(org.strongestCompetency).toBeNull();
    expect(org.priorityCompetency).toBeNull();
    expect(org.heatmap).toHaveLength(1);
    expect(org.heatmap[0]?.overallMean).toBeNull();

    const ind = computeIndividualReport(input, evaluatee);
    expect(ind.completedAssignments).toBe(0);
    expect(ind.overallMean).toBeNull();
    expect(ind.percentile).toBeNull();
    expect(ind.relationGroups).toEqual([]);
    expect(ind.perspectiveAlerts).toEqual([]);
    expect(ind.topStrengths).toEqual([]);
    expect(ind.topOpportunities).toEqual([]);
  });
});

describe('REP-01: Secure Report API, RBAC, Multi-Tenant Isolation & Zero-PII Audit Logs', () => {
  let db: TestSqliteDb;

  beforeEach(() => {
    db = createTestSqliteDb({ migrate: true });
  });

  afterEach(() => {
    db.close();
  });

  it('serves rich demo organizational and individual reports, validates threshold, enforces RBAC & Multi-Tenant isolation, and writes zero-PII audit logs', async () => {
    const { app } = createTestApp();
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    await app.request('/api/dev/seed', { method: 'POST' }, env);

    const adminCookie = await loginAs(app, env, 'admin@demo.example');
    const managerCookie = await loginAs(app, env, 'manager@demo.example');
    const emp1Cookie = await loginAs(app, env, 'employee1@demo.example');

    const projectRow = db.sqlite
      .prepare(
        "SELECT p.id FROM projects p JOIN tenants t ON t.id = p.tenant_id WHERE t.slug = 'demo-org' LIMIT 1",
      )
      .get() as { id: string };
    const managerUser = db.sqlite
      .prepare("SELECT id, name, email FROM users WHERE email = 'manager@demo.example'")
      .get() as { id: string; name: string; email: string };
    const emp1User = db.sqlite
      .prepare("SELECT id, name, email FROM users WHERE email = 'employee1@demo.example'")
      .get() as { id: string; name: string; email: string };
    const emp3User = db.sqlite
      .prepare("SELECT id FROM users WHERE email = 'employee3@demo.example'")
      .get() as { id: string };

    // 1. Unauthenticated -> 401
    expect((await app.request(`/api/admin/projects/${projectRow.id}/reports`, {}, env)).status).toBe(401);
    expect(
      (
        await app.request(
          `/api/admin/projects/${projectRow.id}/reports/evaluatees/${managerUser.id}`,
          {},
          env,
        )
      ).status,
    ).toBe(401);

    // 2. RBAC default-deny: EMPLOYEE and MANAGER receive 403 on BOTH report endpoints
    expect(
      (
        await app.request(
          `/api/admin/projects/${projectRow.id}/reports`,
          { headers: { Cookie: emp1Cookie } },
          env,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await app.request(
          `/api/admin/projects/${projectRow.id}/reports`,
          { headers: { Cookie: managerCookie } },
          env,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await app.request(
          `/api/admin/projects/${projectRow.id}/reports/evaluatees/${managerUser.id}`,
          { headers: { Cookie: managerCookie } },
          env,
        )
      ).status,
    ).toBe(403);

    // 3. Invalid anonymityThreshold -> 400
    const badThresholdRes = await app.request(
      `/api/admin/projects/${projectRow.id}/reports?anonymityThreshold=5`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(badThresholdRes.status).toBe(400);
    const badBody = await badThresholdRes.json<ErrorEnvelope>();
    expect(badBody.error.code).toBe('VALIDATION_ERROR');

    // 4. ADMIN fetches organizational report on seeded demo data
    const orgRes = await app.request(
      `/api/admin/projects/${projectRow.id}/reports`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(orgRes.status).toBe(200);
    const orgBody = await orgRes.json<SuccessEnvelope<ProjectAnalyticsReport>>();
    expect(orgBody.data.anonymityThreshold).toBe(3);
    expect(orgBody.data.completedAssignments).toBe(9);
    expect(orgBody.data.totalAssignments).toBe(15);
    expect(orgBody.data.participationRate).toBe(60);
    expect(orgBody.data.competencySummary).toHaveLength(5);
    expect(orgBody.data.heatmap).toHaveLength(4);
    expect(orgBody.data.orgOverallMean).not.toBeNull();
    expect(orgBody.data.strongestCompetency).not.toBeNull();
    expect(orgBody.data.priorityCompetency).not.toBeNull();

    // 5. ADMIN fetches individual report for manager (3 DIRECT_REPORT + 1 SELF -> passes k=3!)
    const mgrIndRes = await app.request(
      `/api/admin/projects/${projectRow.id}/reports/evaluatees/${managerUser.id}?anonymityThreshold=3`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(mgrIndRes.status).toBe(200);
    const mgrIndBody = await mgrIndRes.json<SuccessEnvelope<IndividualAnalyticsReport>>();
    expect(mgrIndBody.data.completedAssignments).toBe(4);
    expect(mgrIndBody.data.anonymityApplied).toBe(false);
    expect(mgrIndBody.data.relationGroups.map((g) => g.relation)).toEqual(['SELF', 'DIRECT_REPORT']);
    expect(mgrIndBody.data.topStrengths).toHaveLength(3);
    expect(mgrIndBody.data.topOpportunities).toHaveLength(3);
    expect(mgrIndBody.data.qualitativeFeedback).toHaveLength(2);
    expect(mgrIndBody.data.qualitativeFeedback[0]?.comments).toHaveLength(3);

    // 6. ADMIN fetches individual report for emp1 (1 SELF + 1 MANAGER + 1 PEER -> PEER hidden at k=3, shown at k=1)
    const emp1K3Res = await app.request(
      `/api/admin/projects/${projectRow.id}/reports/evaluatees/${emp1User.id}?anonymityThreshold=3`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(emp1K3Res.status).toBe(200);
    const emp1K3Body = await emp1K3Res.json<SuccessEnvelope<IndividualAnalyticsReport>>();
    expect(emp1K3Body.data.anonymityApplied).toBe(true);
    expect(emp1K3Body.data.relationGroups.map((g) => g.relation)).toEqual(['SELF', 'MANAGER']);

    const emp1K1Res = await app.request(
      `/api/admin/projects/${projectRow.id}/reports/evaluatees/${emp1User.id}?anonymityThreshold=1`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(emp1K1Res.status).toBe(200);
    const emp1K1Body = await emp1K1Res.json<SuccessEnvelope<IndividualAnalyticsReport>>();
    expect(emp1K1Body.data.anonymityApplied).toBe(false);
    expect(emp1K1Body.data.relationGroups.map((g) => g.relation)).toEqual(['SELF', 'MANAGER', 'PEER']);
    expect(emp1K1Body.data.perspectiveAlerts.length).toBeGreaterThan(0);

    // 7. Evaluatee with 0 completed evaluations returns clean empty individual report
    const emp3Res = await app.request(
      `/api/admin/projects/${projectRow.id}/reports/evaluatees/${emp3User.id}`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(emp3Res.status).toBe(200);
    const emp3Body = await emp3Res.json<SuccessEnvelope<IndividualAnalyticsReport>>();
    expect(emp3Body.data.completedAssignments).toBe(0);
    expect(emp3Body.data.overallMean).toBeNull();

    // 8. Multi-Tenant isolation: Tenant B ADMIN gets 404 on Tenant A project and evaluatee
    db.sqlite
      .prepare('INSERT INTO tenants (id, name, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run('tenant-b', 'Organización B', 'org-b', FIXED_NOW, FIXED_NOW);
    db.sqlite
      .prepare(
        'INSERT INTO users (id, tenant_id, email, name, role, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)',
      )
      .run('admin-b', 'tenant-b', 'admin@orgb.example', 'Admin B', 'ADMIN', FIXED_NOW, FIXED_NOW);
    db.sqlite
      .prepare(
        "INSERT INTO projects (id, tenant_id, name, status, created_at, updated_at) VALUES (?, ?, ?, 'ACTIVE', ?, ?)",
      )
      .run('proj-b', 'tenant-b', 'Proyecto B', FIXED_NOW, FIXED_NOW);

    const tenantBAdminCookie = await loginAs(app, env, 'admin@orgb.example');

    const crossTenantProjectReport = await app.request(
      `/api/admin/projects/${projectRow.id}/reports`,
      { headers: { Cookie: tenantBAdminCookie } },
      env,
    );
    expect(crossTenantProjectReport.status).toBe(404);

    const crossTenantIndReport = await app.request(
      `/api/admin/projects/${projectRow.id}/reports/evaluatees/${managerUser.id}`,
      { headers: { Cookie: tenantBAdminCookie } },
      env,
    );
    expect(crossTenantIndReport.status).toBe(404);

    // Even using Tenant B's own project with Tenant A's evaluateeId must return 404!
    const crossTenantEvaluateeProbe = await app.request(
      `/api/admin/projects/proj-b/reports/evaluatees/${managerUser.id}`,
      { headers: { Cookie: tenantBAdminCookie } },
      env,
    );
    expect(crossTenantEvaluateeProbe.status).toBe(404);

    // 9. Zero-PII Audit Logs check
    const auditRows = db.sqlite
      .prepare(
        "SELECT action, metadata_json FROM audit_logs WHERE action IN ('ADMIN_PROJECT_REPORT_VIEWED', 'ADMIN_INDIVIDUAL_REPORT_VIEWED')",
      )
      .all() as { action: string; metadata_json: string | null }[];
    expect(auditRows.filter((a) => a.action === 'ADMIN_PROJECT_REPORT_VIEWED')).toHaveLength(1);
    expect(auditRows.filter((a) => a.action === 'ADMIN_INDIVIDUAL_REPORT_VIEWED')).toHaveLength(4);

    const serializedAudit = JSON.stringify(auditRows);
    expect(serializedAudit).not.toContain(managerUser.email);
    expect(serializedAudit).not.toContain(managerUser.name);
    expect(serializedAudit).not.toContain(emp1User.email);
    expect(serializedAudit).not.toContain(emp1User.name);
    expect(serializedAudit).toContain(projectRow.id);
    expect(serializedAudit).toContain('anonymityThreshold');
  });
});
