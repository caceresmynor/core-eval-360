import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  computeIndividualReport,
  computeOrganizationalReport,
  type AnalyticsEngineInput,
} from '../src/domain/services/analytics-engine';
import type {
  CloneProjectResult,
  ProjectQuestionnaireDto,
  QuestionnaireBehaviorDto,
  QuestionnaireQuestionDto,
} from '../src/domain/services/questionnaire-service';
import type { Bindings } from '../src/infra/config';
import { ExcelSpreadsheetReader } from '../src/infra/excel/excel-adapter';
import { AUTH } from '../src/shared/constants';
import type {
  Answer,
  Assignment,
  Behavior,
  Competency,
  Project,
  Question,
  User,
} from '../src/shared/entities';
import type { ErrorEnvelope, SuccessEnvelope } from '../src/shared/envelope';
import { AGREEMENT_SCALE_LABELS_5, FREQUENCY_SCALE_LABELS_7 } from '../src/shared/scale-labels';
import type { AssignmentRelationship } from '../src/shared/types';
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

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'proj-s1',
    tenantId: 'tenant-s1',
    name: 'Ciclo 3 Niveles',
    description: null,
    status: 'ACTIVE',
    weightsJson: null,
    scaleLabelsJson: JSON.stringify(FREQUENCY_SCALE_LABELS_7),
    startsAt: null,
    endsAt: null,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
    ...overrides,
  };
}

function makeUser(id: string, name: string, email: string): User {
  return {
    id,
    tenantId: 'tenant-s1',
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

function makeCompetency(id: string, name: string, order: number): Competency {
  return {
    id,
    tenantId: 'tenant-s1',
    projectId: 'proj-s1',
    name,
    description: null,
    displayOrder: order,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  };
}

function makeBehavior(id: string, competencyId: string, name: string, order: number): Behavior {
  return {
    id,
    tenantId: 'tenant-s1',
    competencyId,
    name,
    description: null,
    sortOrder: order,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  };
}

function makeQuestion(
  id: string,
  competencyId: string,
  behaviorId: string | null,
  prompt: string,
  targetScore: number | null,
  order: number,
): Question {
  return {
    id,
    tenantId: 'tenant-s1',
    competencyId,
    behaviorId,
    prompt,
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    targetScore,
    isRequired: true,
    displayOrder: order,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  };
}

function makeAssignment(
  id: string,
  evaluatorId: string,
  evaluateeId: string,
  relationship: AssignmentRelationship,
): Assignment {
  return {
    id,
    tenantId: 'tenant-s1',
    projectId: 'proj-s1',
    evaluatorId,
    evaluateeId,
    relationship,
    status: 'COMPLETED',
    completedAt: FIXED_NOW,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  };
}

function makeAnswer(id: string, assignmentId: string, questionId: string, ratingValue: number): Answer {
  return {
    id,
    tenantId: 'tenant-s1',
    assignmentId,
    questionId,
    ratingValue,
    textValue: null,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  };
}

describe('SCALE-01: Migration 0004 & 2-Level Backwards Compatibility', () => {
  let sqlite: TestSqliteDb;

  beforeEach(() => {
    sqlite = createTestSqliteDb();
  });

  afterEach(() => {
    sqlite.close();
  });

  it('applies migration 0004 cleanly, supports behaviors + target_score + scale_labels_json, and keeps 2-level questions working', () => {
    sqlite.sqlite.exec(`
      INSERT INTO tenants (id, slug, name, branding_json, created_at, updated_at)
      VALUES ('t1', 't1', 'Org T1', '{}', ${String(FIXED_NOW)}, ${String(FIXED_NOW)});
      INSERT INTO projects (id, tenant_id, name, status, scale_labels_json, created_at, updated_at)
      VALUES ('p1', 't1', 'Proyecto Legacy', 'ACTIVE', NULL, ${String(FIXED_NOW)}, ${String(FIXED_NOW)});
      INSERT INTO competencies (id, tenant_id, project_id, name, display_order, created_at, updated_at)
      VALUES ('c1', 't1', NULL, 'Liderazgo Legacy', 1, ${String(FIXED_NOW)}, ${String(FIXED_NOW)});
      INSERT INTO questions (id, tenant_id, competency_id, behavior_id, prompt, type, scale_min, scale_max, target_score, is_required, display_order, created_at, updated_at)
      VALUES ('q-2level', 't1', 'c1', NULL, 'Pregunta sin comportamiento', 'RATING', 1, 7, NULL, 1, 1, ${String(FIXED_NOW)}, ${String(FIXED_NOW)});
      INSERT INTO behaviors (id, tenant_id, competency_id, name, description, sort_order, created_at, updated_at)
      VALUES ('b1', 't1', 'c1', 'Delegación efectiva', 'Delega con claridad', 1, ${String(FIXED_NOW)}, ${String(FIXED_NOW)});
      INSERT INTO questions (id, tenant_id, competency_id, behavior_id, prompt, type, scale_min, scale_max, target_score, is_required, display_order, created_at, updated_at)
      VALUES ('q-3level', 't1', 'c1', 'b1', 'Pregunta con comportamiento y meta', 'RATING', 1, 7, 6.0, 1, 2, ${String(FIXED_NOW)}, ${String(FIXED_NOW)});
    `);

    const rows = sqlite.sqlite
      .prepare('SELECT id, behavior_id, target_score FROM questions ORDER BY display_order ASC')
      .all() as { id: string; behavior_id: string | null; target_score: number | null }[];
    expect(rows).toEqual([
      { id: 'q-2level', behavior_id: null, target_score: null },
      { id: 'q-3level', behavior_id: 'b1', target_score: 6 },
    ]);

    // ON DELETE SET NULL: deleting behavior clears behavior_id without deleting the question
    sqlite.sqlite.exec(`DELETE FROM behaviors WHERE id = 'b1'`);
    const afterDelete = sqlite.sqlite
      .prepare(`SELECT behavior_id FROM questions WHERE id = 'q-3level'`)
      .get() as { behavior_id: string | null };
    expect(afterDelete.behavior_id).toBeNull();
  });
});

describe('SCALE-01: AnalyticsEngine Level 2 behaviorMetrics, targetScore, 270° & k-Anonymity', () => {
  it('computes behaviorMetrics, targetScore, deltaVsTarget, 360°/270° effective weights, and enforces k-Anonymity', () => {
    const uEval = makeUser('u-eval', 'Evaluado Uno', 'eval@example.com');
    const uSelf = uEval;
    const uMgr = makeUser('u-mgr', 'Jefe Uno', 'mgr@example.com');
    const uPeer1 = makeUser('u-p1', 'Par Uno', 'p1@example.com');
    const uPeer2 = makeUser('u-p2', 'Par Dos', 'p2@example.com');

    const comp = makeCompetency('c1', 'Liderazgo', 1);
    const beh1 = makeBehavior('b1', 'c1', 'Retroalimentación Constructiva', 1);
    const beh2 = makeBehavior('b2', 'c1', 'Delegación y Autonomía', 2);

    const q1 = makeQuestion('q1', 'c1', 'b1', 'Da feedback oportuno', 6, 1);
    const q2 = makeQuestion('q2', 'c1', 'b2', 'Delega con claridad', 5, 2);

    // 270° scenario: no DIRECT_REPORT -> default 50/30/20 renormalizes to MANAGER 71.43% (50/70) / PEER 28.57% (20/70)
    const aSelf = makeAssignment('a-self', uSelf.id, uEval.id, 'SELF');
    const aMgr = makeAssignment('a-mgr', uMgr.id, uEval.id, 'MANAGER');
    const aPeer1 = makeAssignment('a-p1', uPeer1.id, uEval.id, 'PEER');
    const aPeer2 = makeAssignment('a-p2', uPeer2.id, uEval.id, 'PEER');

    const answers: Answer[] = [
      // Behavior 1 (target = 6): Manager = 7, Peers = [6, 6] (avg 6), Self = 6
      // Weighted 270° = 7 * (50/70) + 6 * (20/70) = 470 / 70 = 6.714... -> rounded 6.71
      makeAnswer('ans-1', aSelf.id, q1.id, 6),
      makeAnswer('ans-2', aMgr.id, q1.id, 7),
      makeAnswer('ans-3', aPeer1.id, q1.id, 6),
      makeAnswer('ans-4', aPeer2.id, q1.id, 6),
      // Behavior 2 (target = 5): Manager = 4, Peers = [4, 4] (avg 4), Self = 5
      // Weighted 270° = 4 * (50/70) + 4 * (20/70) = 4.00 -> deltaVsTarget = -1.00 (below target)
      makeAnswer('ans-5', aSelf.id, q2.id, 5),
      makeAnswer('ans-6', aMgr.id, q2.id, 4),
      makeAnswer('ans-7', aPeer1.id, q2.id, 4),
      makeAnswer('ans-8', aPeer2.id, q2.id, 4),
    ];

    const baseInput: AnalyticsEngineInput = {
      tenantName: 'Org Test',
      generatedAt: FIXED_NOW,
      project: makeProject(),
      users: [uEval, uMgr, uPeer1, uPeer2],
      competencies: [comp],
      behaviors: [beh1, beh2],
      questions: [q1, q2],
      assignments: [aSelf, aMgr, aPeer1, aPeer2],
      answers,
      anonymityThreshold: 3,
    };

    // With anonymityThreshold = 3: PEER has count 2 (< 3), so PEER is suppressed in byRelation
    const reportK3 = computeIndividualReport(baseInput, uEval);
    expect(reportK3.evaluationScope).toBe('270');
    expect(reportK3.scaleLabels).toEqual(FREQUENCY_SCALE_LABELS_7);

    // Competency targetScore = avg(6, 5) = 5.5
    const cMetric = reportK3.competencies[0];
    expect(cMetric?.targetScore).toBe(5.5);
    expect(cMetric?.behaviorMetrics).toHaveLength(2);
    expect(reportK3.behaviorMetrics).toHaveLength(2);

    const b1Metric = reportK3.behaviorMetrics.find((b) => b.behaviorId === 'b1');
    const b2Metric = reportK3.behaviorMetrics.find((b) => b.behaviorId === 'b2');

    expect(b1Metric?.weightedMean).toBe(6.71);
    expect(b1Metric?.selfMean).toBe(6);
    expect(b1Metric?.targetScore).toBe(6);
    expect(b1Metric?.deltaVsTarget).toBe(0.71);
    expect(b1Metric?.meetsTarget).toBe(true);
    // k-Anonymity = 3 hides PEER (count 2) while keeping SELF and MANAGER visible
    expect(b1Metric?.byRelation.map((r) => r.relation)).toEqual(['SELF', 'MANAGER']);

    expect(b2Metric?.weightedMean).toBe(4);
    expect(b2Metric?.targetScore).toBe(5);
    expect(b2Metric?.deltaVsTarget).toBe(-1);
    expect(b2Metric?.meetsTarget).toBe(false);

    // With anonymityThreshold = 2: PEER (count 2) becomes visible in behaviorMetrics.byRelation
    const reportK2 = computeIndividualReport({ ...baseInput, anonymityThreshold: 2 }, uEval);
    const b1K2 = reportK2.behaviorMetrics.find((b) => b.behaviorId === 'b1');
    expect(b1K2?.byRelation.map((r) => r.relation)).toEqual(['SELF', 'MANAGER', 'PEER']);
  });

  it('keeps 2-level questionnaires working cleanly with empty behaviorMetrics and null targetScore', () => {
    const uEval = makeUser('u-eval', 'Evaluado Dos', 'eval2@example.com');
    const uMgr = makeUser('u-mgr', 'Jefe Dos', 'mgr2@example.com');
    const comp = makeCompetency('c1', 'Comunicación', 1);
    const q1 = makeQuestion('q1', 'c1', null, 'Escucha activamente', null, 1);
    const aMgr = makeAssignment('a-mgr', uMgr.id, uEval.id, 'MANAGER');

    const input: AnalyticsEngineInput = {
      tenantName: 'Org Test',
      generatedAt: FIXED_NOW,
      project: makeProject({ scaleLabelsJson: null }),
      users: [uEval, uMgr],
      competencies: [comp],
      behaviors: [],
      questions: [q1],
      assignments: [aMgr],
      answers: [makeAnswer('ans-1', aMgr.id, q1.id, 6)],
      anonymityThreshold: 3,
    };

    const org = computeOrganizationalReport(input);
    expect(org.scaleLabels).toBeNull();
    const ind = computeIndividualReport(input, uEval);
    expect(ind.behaviorMetrics).toEqual([]);
    expect(ind.competencies[0]?.targetScore).toBeNull();
    expect(ind.competencies[0]?.deltaVsTarget).toBeNull();
    expect(ind.competencies[0]?.behaviorMetrics).toEqual([]);
  });
});

describe('SCALE-01: HTTP APIs (Behaviors CRUD, Project Cloning, Scale Labels, RBAC, Multi-Tenant & Excel)', () => {
  let sqlite: TestSqliteDb;
  let env: Bindings;
  const reader = new ExcelSpreadsheetReader();

  beforeEach(() => {
    sqlite = createTestSqliteDb();
    env = testEnv({ DB: sqlite.d1, DEMO_MODE: 'true', EMAIL_MODE: 'preview' });
  });

  afterEach(() => {
    sqlite.close();
  });

  it('supports Behaviors CRUD, 409 guard when answered, targetScore validation, and scaleLabels in Evaluator Portal', async () => {
    const { app } = createTestApp();
    const seedRes = await app.request('/api/dev/seed', { method: 'POST' }, env);
    expect(seedRes.status).toBe(200);

    const adminCookie = await loginAs(app, env, 'admin@demo.example');
    const emp1Cookie = await loginAs(app, env, 'employee1@demo.example');

    // Get seeded project
    const listRes = await app.request('/api/admin/projects', { headers: { Cookie: adminCookie } }, env);
    const listBody = await listRes.json<SuccessEnvelope<{ projects: { id: string }[] }>>();
    const projectId = listBody.data.projects[0]?.id ?? '';
    expect(projectId).toBeTruthy();

    // Seeded questionnaire has 5 competencies, 10 behaviors, 12 questions, and scaleLabels 1–7
    const qRes = await app.request(
      `/api/admin/projects/${projectId}/questionnaire`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(qRes.status).toBe(200);
    const qBody = await qRes.json<SuccessEnvelope<ProjectQuestionnaireDto>>();
    expect(qBody.data.competencies).toHaveLength(5);
    expect(qBody.data.totalBehaviors).toBe(10);
    expect(qBody.data.totalQuestions).toBe(12);

    const firstComp = qBody.data.competencies[0];
    const answeredBehavior = firstComp?.behaviors[0];
    expect(answeredBehavior).toBeDefined();

    // Deleting a behavior that has answered questions -> 409 Conflict
    const delAnsweredRes = await app.request(
      `/api/admin/projects/${projectId}/behaviors/${answeredBehavior?.id ?? ''}`,
      { method: 'DELETE', headers: { Cookie: adminCookie } },
      env,
    );
    expect(delAnsweredRes.status).toBe(409);
    const delAnsweredErr = await delAnsweredRes.json<ErrorEnvelope>();
    expect(delAnsweredErr.error.code).toBe('CONFLICT');

    // Create a brand new behavior under first competency
    const createBehRes = await app.request(
      `/api/admin/projects/${projectId}/competencies/${firstComp?.id ?? ''}/behaviors`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          name: 'Coaching de Talento',
          description: 'Acompaña el crecimiento del equipo',
        }),
      },
      env,
    );
    expect(createBehRes.status).toBe(201);
    const createdBeh = await createBehRes.json<SuccessEnvelope<{ behavior: QuestionnaireBehaviorDto }>>();
    expect(createdBeh.data.behavior.name).toBe('Coaching de Talento');
    const createdBehId = createdBeh.data.behavior.id;

    // Update behavior
    const patchBehRes = await app.request(
      `/api/admin/projects/${projectId}/behaviors/${createdBehId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ name: 'Mentoría y Coaching' }),
      },
      env,
    );
    expect(patchBehRes.status).toBe(200);
    const patchedBeh = await patchBehRes.json<SuccessEnvelope<{ behavior: QuestionnaireBehaviorDto }>>();
    expect(patchedBeh.data.behavior.name).toBe('Mentoría y Coaching');

    // Out-of-range targetScore (9 on 1..7) -> 400 Validation Error
    const badTargetRes = await app.request(
      `/api/admin/projects/${projectId}/competencies/${firstComp?.id ?? ''}/questions`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          prompt: 'Pregunta con meta fuera de escala',
          type: 'SCALE',
          scaleMin: 1,
          scaleMax: 7,
          behaviorId: createdBehId,
          targetScore: 9,
          required: true,
        }),
      },
      env,
    );
    expect(badTargetRes.status).toBe(400);

    // Valid question linked to the new behavior with targetScore = 5.5
    const createQRes = await app.request(
      `/api/admin/projects/${projectId}/competencies/${firstComp?.id ?? ''}/questions`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          prompt: 'Acompaña planes de desarrollo individuales',
          type: 'SCALE',
          scaleMin: 1,
          scaleMax: 7,
          behaviorId: createdBehId,
          targetScore: 5.5,
          required: false,
        }),
      },
      env,
    );
    expect(createQRes.status).toBe(201);
    const createdQ = await createQRes.json<SuccessEnvelope<{ question: QuestionnaireQuestionDto }>>();
    expect(createdQ.data.question.behaviorId).toBe(createdBehId);
    expect(createdQ.data.question.targetScore).toBe(5.5);

    // Deleting an unanswered behavior succeeds and unlinks its question (behaviorId -> null)
    const delUnansweredRes = await app.request(
      `/api/admin/projects/${projectId}/behaviors/${createdBehId}`,
      { method: 'DELETE', headers: { Cookie: adminCookie } },
      env,
    );
    expect(delUnansweredRes.status).toBe(200);

    const afterDelQ = await app.request(
      `/api/admin/projects/${projectId}/questionnaire`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    const afterDelBody = await afterDelQ.json<SuccessEnvelope<ProjectQuestionnaireDto>>();
    const unlinkedQ = afterDelBody.data.competencies
      .flatMap((c) => c.questions)
      .find((q) => q.id === createdQ.data.question.id);
    expect(unlinkedQ?.behaviorId).toBeNull();

    // Evaluator Portal exposes scaleLabels and behaviorName
    const evalRes = await app.request('/api/me/evaluations', { headers: { Cookie: emp1Cookie } }, env);
    expect(evalRes.status).toBe(200);
    const evalBody = await evalRes.json<
      SuccessEnvelope<{
        projects: {
          scaleLabels: Record<string, string> | null;
          competencies: { questions: { behaviorName: string | null }[] }[];
        }[];
      }>
    >();
    expect(evalBody.data.projects[0]?.scaleLabels).toEqual(FREQUENCY_SCALE_LABELS_7);
    const withBehavior = evalBody.data.projects[0]?.competencies
      .flatMap((c) => c.questions)
      .filter((q) => q.behaviorName !== null);
    expect((withBehavior ?? []).length).toBeGreaterThanOrEqual(10);
  });

  it('clones projects atomically with new UUIDs, 0 copied assignments, zero-PII audit log, RBAC 403, and Multi-Tenant 404', async () => {
    const { app } = createTestApp();
    await app.request('/api/dev/seed', { method: 'POST' }, env);

    const adminCookie = await loginAs(app, env, 'admin@demo.example');
    const empCookie = await loginAs(app, env, 'employee1@demo.example');
    const mgrCookie = await loginAs(app, env, 'manager@demo.example');

    const listRes = await app.request('/api/admin/projects', { headers: { Cookie: adminCookie } }, env);
    const listBody = await listRes.json<SuccessEnvelope<{ projects: { id: string }[] }>>();
    const sourceId = listBody.data.projects[0]?.id ?? '';

    // Customize source scaleLabels + weights before cloning
    const patchSourceRes = await app.request(
      `/api/admin/projects/${sourceId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          weights: { MANAGER: 60, DIRECT_REPORT: 25, PEER: 15 },
          scaleLabels: AGREEMENT_SCALE_LABELS_5,
        }),
      },
      env,
    );
    expect(patchSourceRes.status).toBe(200);

    // RBAC: EMPLOYEE and MANAGER receive 403
    for (const cookie of [empCookie, mgrCookie]) {
      const forbiddenRes = await app.request(
        `/api/admin/projects/${sourceId}/clone`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookie },
          body: JSON.stringify({ name: 'Clon No Autorizado' }),
        },
        env,
      );
      expect(forbiddenRes.status).toBe(403);
    }

    // Clone project as ADMIN
    const cloneRes = await app.request(
      `/api/admin/projects/${sourceId}/clone`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          name: 'Evaluación 360° — Ciclo 2027',
          description: 'Copia limpia para el ciclo siguiente',
          status: 'DRAFT',
        }),
      },
      env,
    );
    expect(cloneRes.status).toBe(201);
    const cloned = await cloneRes.json<SuccessEnvelope<CloneProjectResult>>();
    expect(cloned.data.project.id).not.toBe(sourceId);
    expect(cloned.data.project.status).toBe('DRAFT');
    expect(cloned.data.project.weights).toEqual({ MANAGER: 60, DIRECT_REPORT: 25, PEER: 15 });
    expect(cloned.data.project.scaleLabels).toEqual(AGREEMENT_SCALE_LABELS_5);
    expect(cloned.data.cloned.sourceProjectId).toBe(sourceId);
    expect(cloned.data.cloned.competenciesCloned).toBe(5);
    expect(cloned.data.cloned.behaviorsCloned).toBe(10);
    expect(cloned.data.cloned.questionsCloned).toBe(12);

    // Verify 0 assignments copied
    const detailRes = await app.request(
      `/api/admin/projects/${cloned.data.project.id}`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(detailRes.status).toBe(200);
    const detailBody = await detailRes.json<
      SuccessEnvelope<{
        metrics: { totalAssignments: number };
        scaleLabels: Record<string, string> | null;
        assignments: unknown[];
      }>
    >();
    expect(detailBody.data.metrics.totalAssignments).toBe(0);
    expect(detailBody.data.assignments).toHaveLength(0);
    expect(detailBody.data.scaleLabels).toEqual(AGREEMENT_SCALE_LABELS_5);

    // Verify brand-new UUIDs across all 3 levels (disjoint from source)
    const [srcQRes, clnQRes] = await Promise.all([
      app.request(
        `/api/admin/projects/${sourceId}/questionnaire`,
        {
          headers: { Cookie: adminCookie },
        },
        env,
      ),
      app.request(
        `/api/admin/projects/${cloned.data.project.id}/questionnaire`,
        {
          headers: { Cookie: adminCookie },
        },
        env,
      ),
    ]);
    const srcQ = await srcQRes.json<SuccessEnvelope<ProjectQuestionnaireDto>>();
    const clnQ = await clnQRes.json<SuccessEnvelope<ProjectQuestionnaireDto>>();

    const srcIds = new Set([
      ...srcQ.data.competencies.map((c) => c.id),
      ...srcQ.data.competencies.flatMap((c) => c.behaviors.map((b) => b.id)),
      ...srcQ.data.competencies.flatMap((c) => c.questions.map((q) => q.id)),
    ]);
    const clnIds = [
      ...clnQ.data.competencies.map((c) => c.id),
      ...clnQ.data.competencies.flatMap((c) => c.behaviors.map((b) => b.id)),
      ...clnQ.data.competencies.flatMap((c) => c.questions.map((q) => q.id)),
    ];
    expect(clnIds).toHaveLength(27);
    for (const id of clnIds) {
      expect(srcIds.has(id)).toBe(false);
    }

    // Verify ADMIN_PROJECT_CLONED audit log has zero PII
    const auditRow = sqlite.sqlite
      .prepare(`SELECT action, metadata_json FROM audit_logs WHERE action = 'ADMIN_PROJECT_CLONED' LIMIT 1`)
      .get() as { action: string; metadata_json: string } | undefined;
    expect(auditRow?.action).toBe('ADMIN_PROJECT_CLONED');
    expect(auditRow?.metadata_json).not.toContain('admin@demo.example');
    expect(auditRow?.metadata_json).toContain(sourceId);

    // Multi-Tenant isolation: Tenant B ADMIN receives 404 on Tenant A clone & behaviors
    sqlite.sqlite.exec(`
      INSERT INTO tenants (id, slug, name, branding_json, created_at, updated_at)
      VALUES ('tenant-b', 'tenant-b', 'Org B', '{}', ${String(FIXED_NOW)}, ${String(FIXED_NOW)});
      INSERT INTO users (id, tenant_id, email, name, role, is_active, created_at, updated_at)
      VALUES ('admin-b', 'tenant-b', 'admin-b@example.org', 'Admin B', 'ADMIN', 1, ${String(FIXED_NOW)}, ${String(FIXED_NOW)});
    `);
    const adminBCookie = await loginAs(app, env, 'admin-b@example.org');

    const crossCloneRes = await app.request(
      `/api/admin/projects/${sourceId}/clone`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminBCookie },
        body: JSON.stringify({ name: 'Intento Cross-Tenant' }),
      },
      env,
    );
    expect(crossCloneRes.status).toBe(404);

    const firstBehaviorId = srcQ.data.competencies[0]?.behaviors[0]?.id ?? '';
    const crossBehRes = await app.request(
      `/api/admin/projects/${sourceId}/behaviors/${firstBehaviorId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminBCookie },
        body: JSON.stringify({ name: 'Hijack' }),
      },
      env,
    );
    expect(crossBehRes.status).toBe(404);
  });

  it('exports BehaviorName column in Evaluaciones360 with anti-Formula Injection protection', async () => {
    const { app } = createTestApp();
    await app.request('/api/dev/seed', { method: 'POST' }, env);

    const adminCookie = await loginAs(app, env, 'admin@demo.example');
    const listRes = await app.request('/api/admin/projects', { headers: { Cookie: adminCookie } }, env);
    const listBody = await listRes.json<SuccessEnvelope<{ projects: { id: string }[] }>>();
    const projectId = listBody.data.projects[0]?.id ?? '';

    // Rename one behavior to a formula payload to prove OWASP neutralization in Evaluaciones360
    const qRes = await app.request(
      `/api/admin/projects/${projectId}/questionnaire`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    const qBody = await qRes.json<SuccessEnvelope<ProjectQuestionnaireDto>>();
    const targetBehaviorId = qBody.data.competencies[0]?.behaviors[0]?.id ?? '';

    const patchRes = await app.request(
      `/api/admin/projects/${projectId}/behaviors/${targetBehaviorId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ name: '=HYPERLINK("https://evil.example","Click")' }),
      },
      env,
    );
    expect(patchRes.status).toBe(200);

    const exportRes = await app.request(
      `/api/admin/projects/${projectId}/export?format=xlsx`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(exportRes.status).toBe(200);
    const bytes = new Uint8Array(await exportRes.arrayBuffer());

    const sheets = await reader.readSheetNames(bytes);
    expect(sheets).toEqual(['ResumenSeguimiento', 'Evaluaciones360']);

    const detailRows = await reader.readSheetByName(bytes, 'Evaluaciones360');
    const headers = detailRows[0] ?? [];
    const compIdx = headers.indexOf('CompetencyName');
    const behIdx = headers.indexOf('BehaviorName');
    expect(compIdx).toBeGreaterThan(-1);
    expect(behIdx).toBe(compIdx + 1);

    const behaviorValues = detailRows.slice(1).map((row) => String(row.at(behIdx) ?? ''));
    expect(behaviorValues).toContain(`'=HYPERLINK("https://evil.example","Click")`);
    expect(behaviorValues).not.toContain(`=HYPERLINK("https://evil.example","Click")`);
  });
});
