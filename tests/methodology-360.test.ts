import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { AdminProjectDetail } from '../src/domain/services/admin-project-service';
import {
  computeIndividualReport,
  computeOrganizationalReport,
  type AnalyticsEngineInput,
  type IndividualAnalyticsReport,
  type ProjectAnalyticsReport,
} from '../src/domain/services/analytics-engine';
import type { EvaluatorPortalPayload } from '../src/domain/services/evaluation-service';
import type { ImportSummary } from '../src/domain/services/import-service';
import type { Bindings } from '../src/infra/config';
import { ExcelSpreadsheetWriter } from '../src/infra/excel/excel-adapter';
import { AUTH, IMPORT_EXCEL_HEADERS } from '../src/shared/constants';
import type { Answer, Assignment, Competency, Project, Question, User } from '../src/shared/entities';
import type { ErrorEnvelope, SuccessEnvelope } from '../src/shared/envelope';
import type { AssignmentRelationship, PerspectiveWeights } from '../src/shared/types';
import { createTestApp, FIXED_NOW, testEnv } from './helpers';
import { createTestSqliteDb, type TestSqliteDb } from './sqlite-d1';

const writer = new ExcelSpreadsheetWriter();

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

function makeMultipart(bytes: Uint8Array, filename: string): FormData {
  const form = new FormData();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  form.append(
    'file',
    new File([copy.buffer], filename, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
  );
  return form;
}

function makeProject(weightsJson: string | null = null): Project {
  return {
    id: 'proj-m1',
    tenantId: 'tenant-m1',
    name: 'Ciclo Metodología 360°',
    description: null,
    status: 'ACTIVE',
    weightsJson,
    scaleLabelsJson: null,
    startsAt: null,
    endsAt: null,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  };
}

function makeUser(id: string, name: string, email: string): User {
  return {
    id,
    tenantId: 'tenant-m1',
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
    tenantId: 'tenant-m1',
    projectId: null,
    name,
    description: null,
    displayOrder: order,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  };
}

function makeQuestion(id: string, competencyId: string, prompt: string, order: number): Question {
  return {
    id,
    tenantId: 'tenant-m1',
    competencyId,
    behaviorId: null,
    prompt,
    type: 'RATING',
    scaleMin: 1,
    scaleMax: 7,
    targetScore: null,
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
    tenantId: 'tenant-m1',
    projectId: 'proj-m1',
    evaluatorId,
    evaluateeId,
    relationship,
    status: 'COMPLETED',
    completedAt: FIXED_NOW,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  };
}

function makeRating(id: string, assignmentId: string, questionId: string, ratingValue: number): Answer {
  return {
    id,
    tenantId: 'tenant-m1',
    assignmentId,
    questionId,
    ratingValue,
    textValue: null,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  };
}

describe('METH-01: Migration 0003 (SQLite/D1 table rebuild + SELF CHECK)', () => {
  it('migrates existing assignments + answers intact, allows SELF self-eval, and enforces CHECK constraints', () => {
    const sqlite = new DatabaseSync(':memory:');
    try {
      sqlite.exec('PRAGMA foreign_keys = ON;');
      const m1 = readFileSync(resolve(process.cwd(), 'migrations/0001_initial.sql'), 'utf8');
      const m2 = readFileSync(resolve(process.cwd(), 'migrations/0002_add_user_phone.sql'), 'utf8');
      const m3 = readFileSync(resolve(process.cwd(), 'migrations/0003_self_eval_and_weights.sql'), 'utf8');

      // Ensure migration 0003 has zero Drizzle statement-breakpoint comments (D1 Console compatible)
      expect(m3).not.toContain('statement-breakpoint');

      sqlite.exec(`BEGIN;\n${m1}\nCOMMIT;`);
      sqlite.exec(`BEGIN;\n${m2}\nCOMMIT;`);

      // Seed existing pre-0003 rows (including answers referencing assignments via FK)
      sqlite
        .prepare(
          `INSERT INTO tenants (id, name, slug, created_at, updated_at) VALUES ('t1', 'Org 1', 'org-1', 1, 1)`,
        )
        .run();
      sqlite
        .prepare(
          `INSERT INTO users (id, tenant_id, email, name, role, is_active, created_at, updated_at)
           VALUES ('u1', 't1', 'u1@org.test', 'U1', 'ADMIN', 1, 1, 1),
                  ('u2', 't1', 'u2@org.test', 'U2', 'EMPLOYEE', 1, 1, 1)`,
        )
        .run();
      sqlite
        .prepare(
          `INSERT INTO competencies (id, tenant_id, name, display_order, created_at, updated_at)
           VALUES ('c1', 't1', 'Comp 1', 1, 1, 1)`,
        )
        .run();
      sqlite
        .prepare(
          `INSERT INTO questions (id, tenant_id, competency_id, prompt, type, scale_min, scale_max, is_required, display_order, created_at, updated_at)
           VALUES ('q1', 't1', 'c1', 'P1', 'RATING', 1, 7, 1, 1, 1, 1)`,
        )
        .run();
      sqlite
        .prepare(
          `INSERT INTO projects (id, tenant_id, name, status, created_at, updated_at)
           VALUES ('p1', 't1', 'Proj 1', 'ACTIVE', 1, 1)`,
        )
        .run();
      sqlite
        .prepare(
          `INSERT INTO assignments (id, tenant_id, project_id, evaluator_id, evaluatee_id, relationship, status, created_at, updated_at)
           VALUES ('a-existing', 't1', 'p1', 'u1', 'u2', 'MANAGER', 'COMPLETED', 1, 1)`,
        )
        .run();
      sqlite
        .prepare(
          `INSERT INTO answers (id, tenant_id, assignment_id, question_id, rating_value, created_at, updated_at)
           VALUES ('ans-existing', 't1', 'a-existing', 'q1', 6, 1, 1)`,
        )
        .run();

      // Run migration 0003 inside transaction (mirroring D1)
      sqlite.exec(`BEGIN;\n${m3}\nCOMMIT;`);

      // Verify existing assignment and dependent answer survived untouched
      const survivingAssignment = sqlite
        .prepare(`SELECT id, relationship FROM assignments WHERE id = 'a-existing'`)
        .get() as { id: string; relationship: string } | undefined;
      expect(survivingAssignment).toEqual({ id: 'a-existing', relationship: 'MANAGER' });

      const survivingAnswer = sqlite
        .prepare(`SELECT id, rating_value FROM answers WHERE id = 'ans-existing'`)
        .get() as { id: string; rating_value: number } | undefined;
      expect(survivingAnswer).toEqual({ id: 'ans-existing', rating_value: 6 });

      // Valid SELF assignment (evaluator_id = evaluatee_id) MUST succeed
      sqlite
        .prepare(
          `INSERT INTO assignments (id, tenant_id, project_id, evaluator_id, evaluatee_id, relationship, status, created_at, updated_at)
           VALUES ('a-self', 't1', 'p1', 'u2', 'u2', 'SELF', 'PENDING', 1, 1)`,
        )
        .run();

      // Answers FK still resolves cleanly against rebuilt assignments table
      sqlite
        .prepare(
          `INSERT INTO answers (id, tenant_id, assignment_id, question_id, rating_value, created_at, updated_at)
           VALUES ('ans-self', 't1', 'a-self', 'q1', 7, 1, 1)`,
        )
        .run();
      expect(() =>
        sqlite
          .prepare(
            `INSERT INTO answers (id, tenant_id, assignment_id, question_id, rating_value, created_at, updated_at)
             VALUES ('ans-bad-fk', 't1', 'non-existent-assignment', 'q1', 5, 1, 1)`,
          )
          .run(),
      ).toThrow(/FOREIGN KEY constraint failed/i);

      // Invalid SELF with different users MUST fail CHECK
      expect(() =>
        sqlite
          .prepare(
            `INSERT INTO assignments (id, tenant_id, project_id, evaluator_id, evaluatee_id, relationship, status, created_at, updated_at)
             VALUES ('a-bad-self', 't1', 'p1', 'u2', 'u1', 'SELF', 'PENDING', 1, 1)`,
          )
          .run(),
      ).toThrow(/CHECK constraint failed/i);

      // Invalid non-SELF with identical users MUST fail CHECK
      expect(() =>
        sqlite
          .prepare(
            `INSERT INTO assignments (id, tenant_id, project_id, evaluator_id, evaluatee_id, relationship, status, created_at, updated_at)
             VALUES ('a-bad-peer', 't1', 'p1', 'u1', 'u1', 'PEER', 'PENDING', 1, 1)`,
          )
          .run(),
      ).toThrow(/CHECK constraint failed/i);

      // projects.weights_json column exists and accepts JSON text
      sqlite
        .prepare(`UPDATE projects SET weights_json = ? WHERE id = 'p1'`)
        .run(JSON.stringify({ MANAGER: 70, DIRECT_REPORT: 20, PEER: 10 }));
      const projRow = sqlite.prepare(`SELECT weights_json FROM projects WHERE id = 'p1'`).get() as {
        weights_json: string | null;
      };
      expect(projRow.weights_json).toBe('{"MANAGER":70,"DIRECT_REPORT":20,"PEER":10}');
    } finally {
      sqlite.close();
    }
  });
});

describe('METH-01: Perspective Weighting, 270° Renormalization, SELF Weight 0% & Johari Window', () => {
  const target = makeUser('u-target', 'Evaluado Modelo', 'target@org.test');
  const mgr = makeUser('u-mgr', 'Jefe', 'mgr@org.test');
  const peer = makeUser('u-peer', 'Par', 'peer@org.test');
  const dr1 = makeUser('u-dr1', 'Colab 1', 'dr1@org.test');
  const dr2 = makeUser('u-dr2', 'Colab 2', 'dr2@org.test');
  const dr3 = makeUser('u-dr3', 'Colab 3', 'dr3@org.test');
  const users = [target, mgr, peer, dr1, dr2, dr3];

  const competencies = [
    makeCompetency('c1', 'Comunicación', 1),
    makeCompetency('c2', 'Estrategia', 2),
    makeCompetency('c3', 'Ejecución', 3),
  ];
  const questions = [
    makeQuestion('q1', 'c1', 'Comunica con claridad', 1),
    makeQuestion('q2', 'c2', 'Piensa estratégicamente', 2),
    makeQuestion('q3', 'c3', 'Cumple compromisos', 3),
  ];

  it('calculates exact weightedMean (50/30/20 vs 70/20/10), guarantees SELF weight = 0%, and classifies Johari Window', () => {
    const assignments = [
      makeAssignment('a-mgr', 'u-mgr', 'u-target', 'MANAGER'),
      makeAssignment('a-dr1', 'u-dr1', 'u-target', 'DIRECT_REPORT'),
      makeAssignment('a-dr2', 'u-dr2', 'u-target', 'DIRECT_REPORT'),
      makeAssignment('a-dr3', 'u-dr3', 'u-target', 'DIRECT_REPORT'),
      makeAssignment('a-peer', 'u-peer', 'u-target', 'PEER'),
      makeAssignment('a-self', 'u-target', 'u-target', 'SELF'),
    ];

    // c1: MANAGER=6, DR=4, PEER=5 -> 50/30/20 = 0.5*6 + 0.3*4 + 0.2*5 = 3.0 + 1.2 + 1.0 = 5.20
    //     SELF=7 -> delta = 7 - 5.20 = +1.80 -> BLIND_SPOT
    // c2: MANAGER=6, DR=6, PEER=6 -> 50/30/20 = 6.00
    //     SELF=4 -> delta = 4 - 6.00 = -2.00 -> HIDDEN_STRENGTH
    // c3: MANAGER=5, DR=5, PEER=5 -> 50/30/20 = 5.00
    //     SELF=5 -> delta = 0.00 -> ALIGNED
    const baseAnswers = [
      makeRating('r1', 'a-mgr', 'q1', 6),
      makeRating('r2', 'a-mgr', 'q2', 6),
      makeRating('r3', 'a-mgr', 'q3', 5),
      makeRating('r4', 'a-dr1', 'q1', 4),
      makeRating('r5', 'a-dr1', 'q2', 6),
      makeRating('r6', 'a-dr1', 'q3', 5),
      makeRating('r7', 'a-dr2', 'q1', 4),
      makeRating('r8', 'a-dr2', 'q2', 6),
      makeRating('r9', 'a-dr2', 'q3', 5),
      makeRating('r10', 'a-dr3', 'q1', 4),
      makeRating('r11', 'a-dr3', 'q2', 6),
      makeRating('r12', 'a-dr3', 'q3', 5),
      makeRating('r13', 'a-peer', 'q1', 5),
      makeRating('r14', 'a-peer', 'q2', 6),
      makeRating('r15', 'a-peer', 'q3', 5),
    ];

    const answersWithSelfA = [
      ...baseAnswers,
      makeRating('s1', 'a-self', 'q1', 7),
      makeRating('s2', 'a-self', 'q2', 4),
      makeRating('s3', 'a-self', 'q3', 5),
    ];
    const answersWithSelfExtreme = [
      ...baseAnswers,
      makeRating('s1', 'a-self', 'q1', 1),
      makeRating('s2', 'a-self', 'q2', 1),
      makeRating('s3', 'a-self', 'q3', 1),
    ];

    const inputDefault: AnalyticsEngineInput = {
      project: makeProject(null),
      tenantName: 'Org Test',
      competencies,
      questions,
      assignments,
      answers: answersWithSelfA,
      users,
      anonymityThreshold: 3,
      generatedAt: FIXED_NOW,
    };

    const report503020 = computeIndividualReport(inputDefault, target);
    const org503020 = computeOrganizationalReport(inputDefault);

    // Full 360° scope (all 3 weighted groups present)
    expect(report503020.evaluationScope).toBe('360');
    expect(report503020.missingPerspectives).toEqual([]);
    expect(report503020.effectiveWeights).toEqual({ MANAGER: 50, DIRECT_REPORT: 30, PEER: 20 });

    // Overall weighted mean:
    // MANAGER mean = (6+6+5)/3 = 17/3; DR mean = (4+6+5)/3 = 5; PEER mean = (5+6+5)/3 = 16/3
    // 0.5*(17/3) + 0.3*(5) + 0.2*(16/3) = (8.5 + 4.5 + 3.2)/... = 2.8333 + 1.5 + 1.0667 = 5.40
    expect(report503020.weightedMean).toBe(5.4);
    expect(report503020.selfMean).toBe(5.33); // (7+4+5)/3 = 5.33
    expect(report503020.selfVsOthersDelta).toBe(-0.07);

    // Competency c1 weightedMean = 5.20
    const comp1 = report503020.competencies.find((c) => c.competencyId === 'c1');
    expect(comp1?.weightedMean).toBe(5.2);
    expect(comp1?.selfMean).toBe(7);

    // k-Anonymity at k=3: SELF (>=1), MANAGER (>=1), DIRECT_REPORT (3>=3) visible; PEER (1<3) suppressed
    expect(report503020.anonymityApplied).toBe(true);
    expect(report503020.relationGroups.map((g) => g.relation)).toEqual(['SELF', 'MANAGER', 'DIRECT_REPORT']);

    // Johari Window classifications
    expect(report503020.johariInsights).toEqual([
      {
        competencyId: 'c1',
        competencyName: 'Comunicación',
        selfMean: 7,
        othersMean: 5.2,
        delta: 1.8,
        classification: 'BLIND_SPOT',
      },
      {
        competencyId: 'c2',
        competencyName: 'Estrategia',
        selfMean: 4,
        othersMean: 6,
        delta: -2,
        classification: 'HIDDEN_STRENGTH',
      },
      {
        competencyId: 'c3',
        competencyName: 'Ejecución',
        selfMean: 5,
        othersMean: 5,
        delta: 0,
        classification: 'ALIGNED',
      },
    ]);

    // Deterministic PDI insights include JOHARI_BLIND_SPOT and JOHARI_HIDDEN_STRENGTH with exact absolute delta
    const blindSpotInsight = report503020.developmentInsights.find((i) => i.code === 'JOHARI_BLIND_SPOT');
    expect(blindSpotInsight).toMatchObject({
      competencyId: 'c1',
      metricValue: 1.8, // Exact |7.00 - 5.20|, NOT selfMean (7.00)
      secondaryValue: 7,
    });
    const hiddenStrengthInsight = report503020.developmentInsights.find(
      (i) => i.code === 'JOHARI_HIDDEN_STRENGTH',
    );
    expect(hiddenStrengthInsight).toMatchObject({
      competencyId: 'c2',
      metricValue: 2, // Exact |4.00 - 6.00|, NOT othersMean (6.00)
      secondaryValue: 6,
    });

    // SELF weight MUST be strictly 0%: changing SELF answers to 1s must NOT change weightedMean, overallMean, or orgOverallMean
    const reportExtremeSelf = computeIndividualReport(
      { ...inputDefault, answers: answersWithSelfExtreme },
      target,
    );
    const orgExtremeSelf = computeOrganizationalReport({
      ...inputDefault,
      answers: answersWithSelfExtreme,
    });
    expect(reportExtremeSelf.weightedMean).toBe(report503020.weightedMean);
    expect(reportExtremeSelf.overallMean).toBe(report503020.overallMean);
    expect(orgExtremeSelf.orgOverallMean).toBe(org503020.orgOverallMean);

    // Switching project weights to 70/20/10 changes weightedMean deterministically:
    // c1: 0.7*6 + 0.2*4 + 0.1*5 = 4.2 + 0.8 + 0.5 = 5.50
    const report702010 = computeIndividualReport(
      {
        ...inputDefault,
        project: makeProject(JSON.stringify({ MANAGER: 70, DIRECT_REPORT: 20, PEER: 10 })),
      },
      target,
    );
    expect(report702010.competencies.find((c) => c.competencyId === 'c1')?.weightedMean).toBe(5.5);
  });

  it('automatically renormalizes to 270° when DIRECT_REPORT is missing (50/70 and 20/70)', () => {
    const assignments = [
      makeAssignment('a-mgr', 'u-mgr', 'u-target', 'MANAGER'),
      makeAssignment('a-peer', 'u-peer', 'u-target', 'PEER'),
    ];
    const answers = [
      makeRating('r1', 'a-mgr', 'q1', 7),
      makeRating('r2', 'a-mgr', 'q2', 7),
      makeRating('r3', 'a-mgr', 'q3', 7),
      makeRating('r4', 'a-peer', 'q1', 3.5),
      makeRating('r5', 'a-peer', 'q2', 3.5),
      makeRating('r6', 'a-peer', 'q3', 3.5),
    ];

    const report = computeIndividualReport(
      {
        project: makeProject(JSON.stringify({ MANAGER: 50, DIRECT_REPORT: 30, PEER: 20 })),
        tenantName: 'Org Test',
        competencies,
        questions,
        assignments,
        answers,
        users,
        anonymityThreshold: 1,
        generatedAt: FIXED_NOW,
      },
      target,
    );

    expect(report.evaluationScope).toBe('270');
    expect(report.missingPerspectives).toEqual(['DIRECT_REPORT']);
    expect(report.effectiveWeights).toEqual({ MANAGER: 71.43, DIRECT_REPORT: 0, PEER: 28.57 });
    // Exact unrounded weighted mean: (50/70)*7 + (20/70)*3.5 = 5 + 1 = 6.00
    expect(report.weightedMean).toBe(6);
  });
});

describe('METH-01: HTTP APIs (Excel auto-SELF, Project Weights CRUD, RBAC, Multi-Tenant & Demo Seed)', () => {
  let db: TestSqliteDb;

  beforeEach(() => {
    db = createTestSqliteDb({ migrate: true });
  });

  afterEach(() => {
    db.close();
  });

  it('imports auto-SELF and explicit RelationType in Excel, keeps 7-col compatible, and rejects invalid SELF rows with 207', async () => {
    const { app } = createTestApp();
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    await app.request('/api/dev/seed', { method: 'POST' }, env);
    const adminCookie = await loginAs(app, env, 'admin@demo.example');

    // 1. 7-column file where EvaluatorEmail === EvaluateeEmail automatically creates SELF assignment (HTTP 200)
    const autoSelfXlsx = await writer.writeSheet('AutoSelf', [
      [...IMPORT_EXCEL_HEADERS],
      [
        'auto1@demo.example',
        'Andrea Lider',
        'auto1@demo.example',
        'Andrea Lider',
        'Proyecto Auto 360',
        'Organización Demo 360',
        'MANAGER',
      ],
    ]);

    const resAuto = await app.request(
      '/api/import',
      {
        method: 'POST',
        headers: { Cookie: adminCookie },
        body: makeMultipart(autoSelfXlsx, 'auto-self.xlsx'),
      },
      env,
    );
    expect(resAuto.status).toBe(200);
    const autoBody = await resAuto.json<ImportSummary>();
    expect(autoBody.assignmentsCreated).toBe(1);
    expect(autoBody.errors).toEqual([]);

    const savedRel = db.sqlite
      .prepare(
        `SELECT a.relationship
         FROM assignments a
         JOIN projects p ON p.id = a.project_id
         WHERE p.name = 'Proyecto Auto 360'`,
      )
      .get() as { relationship: string } | undefined;
    expect(savedRel?.relationship).toBe('SELF');

    // 2. Explicit RelationType column: valid MANAGER/DIRECT_REPORT/SELF + invalid SELF mismatch -> HTTP 207
    const mixedRelXlsx = await writer.writeSheet('RelTypes', [
      [...IMPORT_EXCEL_HEADERS, 'RelationType'],
      [
        'boss@demo.example',
        'Jefa Uno',
        'dev@demo.example',
        'Dev Uno',
        'Proyecto Rel',
        'Organización Demo 360',
        'MANAGER',
        'MANAGER',
      ],
      [
        'dev@demo.example',
        'Dev Uno',
        'boss@demo.example',
        'Jefa Uno',
        'Proyecto Rel',
        'Organización Demo 360',
        'EMPLOYEE',
        'DIRECT_REPORT',
      ],
      // Invalid: RelationType=SELF with different emails
      [
        'boss@demo.example',
        'Jefa Uno',
        'dev2@demo.example',
        'Dev Dos',
        'Proyecto Rel',
        'Organización Demo 360',
        'EMPLOYEE',
        'SELF',
      ],
      // Invalid: unknown RelationType
      [
        'boss@demo.example',
        'Jefa Uno',
        'dev3@demo.example',
        'Dev Tres',
        'Proyecto Rel',
        'Organización Demo 360',
        'EMPLOYEE',
        'CLIENT_EXTERNAL',
      ],
    ]);

    const resRel = await app.request(
      '/api/import',
      {
        method: 'POST',
        headers: { Cookie: adminCookie },
        body: makeMultipart(mixedRelXlsx, 'rel-types.xlsx'),
      },
      env,
    );
    expect(resRel.status).toBe(207);
    const relBody = await resRel.json<ImportSummary>();
    expect(relBody.assignmentsCreated).toBe(2);
    expect(relBody.errors).toHaveLength(2);
    expect(relBody.errors.every((e) => e.code === 'INVALID_RELATION_TYPE')).toBe(true);
  });

  it('validates & persists project weights, enforces RBAC/Multi-Tenant isolation, and exposes rich demo Johari + 270° reports', async () => {
    const { app } = createTestApp();
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    await app.request('/api/dev/seed', { method: 'POST' }, env);
    const adminCookie = await loginAs(app, env, 'admin@demo.example');
    const managerCookie = await loginAs(app, env, 'manager@demo.example');
    const emp2Cookie = await loginAs(app, env, 'employee2@demo.example');

    const projectRow = db.sqlite
      .prepare(
        "SELECT p.id FROM projects p JOIN tenants t ON t.id = p.tenant_id WHERE t.slug = 'demo-org' LIMIT 1",
      )
      .get() as { id: string };
    const carlosRow = db.sqlite
      .prepare("SELECT id FROM users WHERE email = 'manager@demo.example'")
      .get() as { id: string };
    const elenaRow = db.sqlite
      .prepare("SELECT id FROM users WHERE email = 'employee1@demo.example'")
      .get() as { id: string };
    const diegoRow = db.sqlite
      .prepare("SELECT id FROM users WHERE email = 'employee2@demo.example'")
      .get() as { id: string };

    // 1. Diego sees pending SELF assignment in Evaluator Portal
    const portalRes = await app.request('/api/me/evaluations', { headers: { Cookie: emp2Cookie } }, env);
    expect(portalRes.status).toBe(200);
    const portalBody = await portalRes.json<SuccessEnvelope<EvaluatorPortalPayload>>();
    const diegoSelf = portalBody.data.projects[0]?.assignments.find((a) => a.relationship === 'SELF');
    expect(diegoSelf).toBeDefined();
    expect(diegoSelf?.status).toBe('PENDING');

    // 2. Demo reports immediately showcase Blind Spot (Carlos), Hidden Strength (Elena), and 270° (Diego)
    const carlosRes = await app.request(
      `/api/admin/projects/${projectRow.id}/reports/evaluatees/${carlosRow.id}?anonymityThreshold=3`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(carlosRes.status).toBe(200);
    const carlosReport = (await carlosRes.json<SuccessEnvelope<IndividualAnalyticsReport>>()).data;
    const carlosBlindSpot = carlosReport.johariInsights.find((j) => j.classification === 'BLIND_SPOT');
    expect(carlosBlindSpot).toBeDefined();
    expect(carlosBlindSpot?.delta).toBe(2.17);
    const carlosBlindSpotPdi = carlosReport.developmentInsights.find((i) => i.code === 'JOHARI_BLIND_SPOT');
    expect(carlosBlindSpotPdi?.metricValue).toBe(2.17);
    expect(carlosBlindSpotPdi?.metricValue).not.toBe(6.5);

    const elenaRes = await app.request(
      `/api/admin/projects/${projectRow.id}/reports/evaluatees/${elenaRow.id}?anonymityThreshold=1`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(elenaRes.status).toBe(200);
    const elenaReport = (await elenaRes.json<SuccessEnvelope<IndividualAnalyticsReport>>()).data;
    const elenaHiddenPdis = elenaReport.developmentInsights.filter(
      (i) => i.code === 'JOHARI_HIDDEN_STRENGTH',
    );
    expect(elenaHiddenPdis.length).toBeGreaterThan(0);
    for (const insight of elenaHiddenPdis) {
      const matchingJohari = elenaReport.johariInsights.find(
        (j) => j.competencyId === insight.competencyId && j.classification === 'HIDDEN_STRENGTH',
      );
      expect(matchingJohari).toBeDefined();
      expect(insight.metricValue).toBe(Math.abs(matchingJohari?.delta ?? 0));
      expect(insight.metricValue).not.toBe(matchingJohari?.othersMean);
    }
    expect(elenaReport.evaluationScope).toBe('270');

    const diegoRes = await app.request(
      `/api/admin/projects/${projectRow.id}/reports/evaluatees/${diegoRow.id}?anonymityThreshold=1`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(diegoRes.status).toBe(200);
    const diegoReport = (await diegoRes.json<SuccessEnvelope<IndividualAnalyticsReport>>()).data;
    expect(diegoReport.evaluationScope).toBe('270');
    expect(diegoReport.missingPerspectives).toEqual(['DIRECT_REPORT']);
    expect(diegoReport.effectiveWeights).toEqual({ MANAGER: 71.43, DIRECT_REPORT: 0, PEER: 28.57 });

    // 3. Invalid weights rejected (sum != 100 -> 400; negative -> 400)
    const badSumRes = await app.request(
      `/api/admin/projects/${projectRow.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ weights: { MANAGER: 60, DIRECT_REPORT: 30, PEER: 30 } }),
      },
      env,
    );
    expect(badSumRes.status).toBe(400);
    expect((await badSumRes.json<ErrorEnvelope>()).error.code).toBe('VALIDATION_ERROR');

    const negativeRes = await app.request(
      `/api/admin/projects/${projectRow.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ weights: { MANAGER: 110, DIRECT_REPORT: -10, PEER: 0 } }),
      },
      env,
    );
    expect(negativeRes.status).toBe(400);

    // 4. RBAC: MANAGER cannot update project weights (403)
    const mgrPatchRes = await app.request(
      `/api/admin/projects/${projectRow.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: managerCookie },
        body: JSON.stringify({ weights: { MANAGER: 70, DIRECT_REPORT: 20, PEER: 10 } }),
      },
      env,
    );
    expect(mgrPatchRes.status).toBe(403);

    // 5. ADMIN updates weights to 70/20/10 -> reflected in detail + renormalized 270° report for Diego (70/80 = 87.5%, 10/80 = 12.5%)
    const newWeights: PerspectiveWeights = { MANAGER: 70, DIRECT_REPORT: 20, PEER: 10 };
    const patchRes = await app.request(
      `/api/admin/projects/${projectRow.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ weights: newWeights }),
      },
      env,
    );
    expect(patchRes.status).toBe(200);

    const detailRes = await app.request(
      `/api/admin/projects/${projectRow.id}`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(detailRes.status).toBe(200);
    const detail = (await detailRes.json<SuccessEnvelope<AdminProjectDetail>>()).data;
    expect(detail.weights).toEqual(newWeights);

    const diegoAfterRes = await app.request(
      `/api/admin/projects/${projectRow.id}/reports/evaluatees/${diegoRow.id}?anonymityThreshold=1`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    const diegoAfter = (await diegoAfterRes.json<SuccessEnvelope<IndividualAnalyticsReport>>()).data;
    expect(diegoAfter.configuredWeights).toEqual(newWeights);
    expect(diegoAfter.effectiveWeights).toEqual({ MANAGER: 87.5, DIRECT_REPORT: 0, PEER: 12.5 });

    // 6. Multi-Tenant isolation: Tenant B ADMIN receives 404 when trying to PATCH Tenant A project weights
    db.sqlite
      .prepare(
        `INSERT INTO tenants (id, name, slug, created_at, updated_at) VALUES ('tenant-b', 'Org B', 'org-b', ?, ?)`,
      )
      .run(FIXED_NOW, FIXED_NOW);
    db.sqlite
      .prepare(
        `INSERT INTO users (id, tenant_id, email, name, role, is_active, created_at, updated_at)
         VALUES ('admin-b', 'tenant-b', 'admin@orgb.example', 'Admin B', 'ADMIN', 1, ?, ?)`,
      )
      .run(FIXED_NOW, FIXED_NOW);
    const tenantBCookie = await loginAs(app, env, 'admin@orgb.example');

    const crossTenantPatch = await app.request(
      `/api/admin/projects/${projectRow.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: tenantBCookie },
        body: JSON.stringify({ weights: { MANAGER: 34, DIRECT_REPORT: 33, PEER: 33 } }),
      },
      env,
    );
    expect(crossTenantPatch.status).toBe(404);

    // Org report reflects configuredWeights and zero PII in audit logs
    const orgRes = await app.request(
      `/api/admin/projects/${projectRow.id}/reports`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    const orgReport = (await orgRes.json<SuccessEnvelope<ProjectAnalyticsReport>>()).data;
    expect(orgReport.configuredWeights).toEqual(newWeights);

    const auditRows = db.sqlite
      .prepare("SELECT action, metadata_json FROM audit_logs WHERE action = 'ADMIN_PROJECT_UPDATED'")
      .all() as { action: string; metadata_json: string | null }[];
    expect(auditRows.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(auditRows)).not.toContain('admin@demo.example');
    expect(JSON.stringify(auditRows)).not.toContain('Diego');
  });
});
