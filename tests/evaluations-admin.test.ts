import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type {
  AdminProjectDetail,
  AdminProjectSummary,
  IssueProjectMagicLinksResult,
} from '../src/domain/services/admin-project-service';
import type {
  EvaluatorPortalPayload,
  SubmitAssignmentResult,
} from '../src/domain/services/evaluation-service';
import type { Bindings } from '../src/infra/config';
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

describe('BACK-03 & SEC-01: Evaluator Dual Portal, Admin API, RBAC & Multi-Tenant Isolation', () => {
  let db: TestSqliteDb;

  beforeEach(() => {
    db = createTestSqliteDb({ migrate: true });
  });

  afterEach(() => {
    db.close();
  });

  it('completes evaluator workflow: GET evaluations -> partial PUT -> incomplete submit (400) -> complete -> submit (200) -> resubmit (409)', async () => {
    const { app } = createTestApp();
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    await app.request('/api/dev/seed', { method: 'POST' }, env);
    const emp1Cookie = await loginAs(app, env, 'employee1@demo.example');

    // 1. GET /api/me/evaluations
    const evalRes = await app.request('/api/me/evaluations', { headers: { Cookie: emp1Cookie } }, env);
    expect(evalRes.status).toBe(200);
    const evalBody = await evalRes.json<SuccessEnvelope<EvaluatorPortalPayload>>();

    expect(evalBody.data.competencies).toHaveLength(5);
    const allQuestions = evalBody.data.competencies.flatMap((c) => c.questions);
    expect(allQuestions).toHaveLength(12);
    expect(evalBody.data.projects).toHaveLength(1);

    const assignment = evalBody.data.projects[0]?.assignments.find((a) => a.status === 'PENDING');
    expect(assignment).toBeDefined();
    if (!assignment) return;
    expect(assignment.status).toBe('PENDING');
    expect(assignment.progress.answeredCount).toBe(0);

    const ratingQuestions = allQuestions.filter((q) => q.type === 'RATING');
    const openQuestions = allQuestions.filter((q) => q.type === 'OPEN');
    expect(ratingQuestions).toHaveLength(10);
    expect(openQuestions).toHaveLength(2);
    const firstRating = ratingQuestions[0];
    if (!firstRating) return;

    // 2. Partial PUT (autosave draft)
    const draftRes = await app.request(
      `/api/assignments/${assignment.id}/answers`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: emp1Cookie },
        body: JSON.stringify({
          answers: [{ questionId: firstRating.id, ratingValue: 6 }],
        }),
      },
      env,
    );
    expect(draftRes.status).toBe(200);

    // 3. Submit incomplete -> 400 VALIDATION_ERROR
    const incompleteSubmit = await app.request(
      `/api/assignments/${assignment.id}/submit`,
      { method: 'POST', headers: { Cookie: emp1Cookie } },
      env,
    );
    expect(incompleteSubmit.status).toBe(400);
    const incompleteBody = await incompleteSubmit.json<ErrorEnvelope>();
    expect(incompleteBody.error.code).toBe('VALIDATION_ERROR');

    // 4. Save remaining required questions
    const fullDraftRes = await app.request(
      `/api/assignments/${assignment.id}/answers`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: emp1Cookie },
        body: JSON.stringify({
          answers: [
            ...ratingQuestions.map((q) => ({ questionId: q.id, ratingValue: 7 })),
            ...openQuestions.map((q) => ({
              questionId: q.id,
              textValue: 'Excelente disposición para colaborar.',
            })),
          ],
        }),
      },
      env,
    );
    expect(fullDraftRes.status).toBe(200);

    // 5. Submit complete -> 200 COMPLETED
    const submitRes = await app.request(
      `/api/assignments/${assignment.id}/submit`,
      { method: 'POST', headers: { Cookie: emp1Cookie } },
      env,
    );
    expect(submitRes.status).toBe(200);
    const submitBody = await submitRes.json<SuccessEnvelope<SubmitAssignmentResult>>();
    expect(submitBody.data.status).toBe('COMPLETED');
    expect(submitBody.data.completedAt).toBe(FIXED_NOW);

    // 6. Second submit -> 409 CONFLICT
    const resubmitRes = await app.request(
      `/api/assignments/${assignment.id}/submit`,
      { method: 'POST', headers: { Cookie: emp1Cookie } },
      env,
    );
    expect(resubmitRes.status).toBe(409);

    // 7. Audit log has ASSIGNMENT_SUBMITTED without leaking answer text
    const auditRows = db.sqlite
      .prepare("SELECT action, metadata_json FROM audit_logs WHERE action = 'ASSIGNMENT_SUBMITTED'")
      .all() as { action: string; metadata_json: string | null }[];
    expect(auditRows).toHaveLength(1);
    expect(JSON.stringify(auditRows)).not.toContain('Excelente disposición');
  });

  it('enforces RBAC default-deny, evaluator ownership and strict Multi-Tenant isolation', async () => {
    const { app } = createTestApp();
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    await app.request('/api/dev/seed', { method: 'POST' }, env);

    const adminCookie = await loginAs(app, env, 'admin@demo.example');
    const managerCookie = await loginAs(app, env, 'manager@demo.example');
    const emp1Cookie = await loginAs(app, env, 'employee1@demo.example');
    const emp2Cookie = await loginAs(app, env, 'employee2@demo.example');

    // Unauthenticated -> 401
    expect((await app.request('/api/me/evaluations', {}, env)).status).toBe(401);
    expect((await app.request('/api/admin/projects', {}, env)).status).toBe(401);

    // EMPLOYEE blocked (403) on /api/admin/*
    expect((await app.request('/api/admin/projects', { headers: { Cookie: emp1Cookie } }, env)).status).toBe(
      403,
    );

    // MANAGER allowed on GET /api/admin/projects, blocked (403) on POST magic-links
    const mgrProjectsRes = await app.request(
      '/api/admin/projects',
      { headers: { Cookie: managerCookie } },
      env,
    );
    expect(mgrProjectsRes.status).toBe(200);
    const mgrProjectsBody = await mgrProjectsRes.json<SuccessEnvelope<{ projects: AdminProjectSummary[] }>>();
    expect(mgrProjectsBody.data.projects).toHaveLength(1);
    const demoProject = mgrProjectsBody.data.projects[0];
    expect(demoProject?.metrics.totalAssignments).toBe(15);
    if (!demoProject) return;

    const mgrDetailRes = await app.request(
      `/api/admin/projects/${demoProject.id}`,
      { headers: { Cookie: managerCookie } },
      env,
    );
    expect(mgrDetailRes.status).toBe(200);
    const mgrDetailBody = await mgrDetailRes.json<SuccessEnvelope<AdminProjectDetail>>();
    expect(mgrDetailBody.data.assignments).toHaveLength(15);

    const mgrIssueRes = await app.request(
      `/api/admin/projects/${demoProject.id}/magic-links`,
      { method: 'POST', headers: { Cookie: managerCookie } },
      env,
    );
    expect(mgrIssueRes.status).toBe(403);

    // ADMIN allowed on POST /api/admin/projects/:id/magic-links -> returns preview links
    const adminIssueRes = await app.request(
      `/api/admin/projects/${demoProject.id}/magic-links`,
      { method: 'POST', headers: { Cookie: adminCookie } },
      env,
    );
    expect(adminIssueRes.status).toBe(200);
    const adminIssueBody = await adminIssueRes.json<SuccessEnvelope<IssueProjectMagicLinksResult>>();
    expect(adminIssueBody.data.issuedCount).toBe(4); // manager + 3 employees have pending assignments
    expect(adminIssueBody.data.links).toHaveLength(4);
    expect(adminIssueBody.data.links?.every((l) => Boolean(l.previewUrl))).toBe(true);

    // Evaluator ownership: emp2 CANNOT modify or submit emp1's assignment (403)
    const emp1EvalRes = await app.request('/api/me/evaluations', { headers: { Cookie: emp1Cookie } }, env);
    const emp1EvalBody = await emp1EvalRes.json<SuccessEnvelope<EvaluatorPortalPayload>>();
    const emp1Assignment = emp1EvalBody.data.projects[0]?.assignments.find((a) => a.status === 'PENDING');
    const firstQuestionId = emp1EvalBody.data.competencies[0]?.questions[0]?.id;
    expect(emp1Assignment).toBeDefined();
    expect(firstQuestionId).toBeDefined();
    if (!emp1Assignment || !firstQuestionId) return;

    const crossEvaluatorPut = await app.request(
      `/api/assignments/${emp1Assignment.id}/answers`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: emp2Cookie },
        body: JSON.stringify({ answers: [{ questionId: firstQuestionId, ratingValue: 5 }] }),
      },
      env,
    );
    expect(crossEvaluatorPut.status).toBe(403);

    const crossEvaluatorSubmit = await app.request(
      `/api/assignments/${emp1Assignment.id}/submit`,
      { method: 'POST', headers: { Cookie: emp2Cookie } },
      env,
    );
    expect(crossEvaluatorSubmit.status).toBe(403);

    // Multi-Tenant isolation: create Tenant B admin and verify 404 on Tenant A project & assignment
    db.sqlite
      .prepare('INSERT INTO tenants (id, name, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run('tenant-b', 'Organización B', 'org-b', FIXED_NOW, FIXED_NOW);
    db.sqlite
      .prepare(
        'INSERT INTO users (id, tenant_id, email, name, role, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)',
      )
      .run('admin-b', 'tenant-b', 'admin@orgb.example', 'Admin B', 'ADMIN', FIXED_NOW, FIXED_NOW);

    const tenantBAdminCookie = await loginAs(app, env, 'admin@orgb.example');

    const crossTenantProjects = await app.request(
      '/api/admin/projects',
      { headers: { Cookie: tenantBAdminCookie } },
      env,
    );
    const crossTenantProjectsBody =
      await crossTenantProjects.json<SuccessEnvelope<{ projects: AdminProjectSummary[] }>>();
    expect(crossTenantProjectsBody.data.projects).toEqual([]);

    const crossTenantProjectDetail = await app.request(
      `/api/admin/projects/${demoProject.id}`,
      { headers: { Cookie: tenantBAdminCookie } },
      env,
    );
    expect(crossTenantProjectDetail.status).toBe(404);

    const crossTenantAssignmentPut = await app.request(
      `/api/assignments/${emp1Assignment.id}/answers`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: tenantBAdminCookie },
        body: JSON.stringify({ answers: [{ questionId: firstQuestionId, ratingValue: 5 }] }),
      },
      env,
    );
    expect(crossTenantAssignmentPut.status).toBe(404);
  });

  it('UI-02: aggregates multiple pending assignments per evaluator into a single unique pendingEvaluators entry', async () => {
    const { app } = createTestApp();
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    await app.request('/api/dev/seed', { method: 'POST' }, env);
    const adminCookie = await loginAs(app, env, 'admin@demo.example');

    const projectRow = db.sqlite.prepare('SELECT id, tenant_id FROM projects LIMIT 1').get() as {
      id: string;
      tenant_id: string;
    };
    const emp1 = db.sqlite.prepare("SELECT id FROM users WHERE email = 'employee1@demo.example'").get() as {
      id: string;
    };
    const emp3 = db.sqlite.prepare("SELECT id FROM users WHERE email = 'employee3@demo.example'").get() as {
      id: string;
    };
    const admin = db.sqlite.prepare("SELECT id FROM users WHERE email = 'admin@demo.example'").get() as {
      id: string;
    };

    // Give emp1 TWO additional PENDING assignments (total 3 pending for emp1 in the same project)
    const insertAsgn = db.sqlite.prepare(
      `INSERT INTO assignments (id, tenant_id, project_id, evaluator_id, evaluatee_id, relationship, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'PEER', 'PENDING', ?, ?)`,
    );
    insertAsgn.run(
      'extra-pending-1',
      projectRow.tenant_id,
      projectRow.id,
      emp1.id,
      emp3.id,
      FIXED_NOW,
      FIXED_NOW,
    );
    insertAsgn.run(
      'extra-pending-2',
      projectRow.tenant_id,
      projectRow.id,
      emp1.id,
      admin.id,
      FIXED_NOW,
      FIXED_NOW,
    );

    const res = await app.request(
      `/api/admin/projects/${projectRow.id}`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(res.status).toBe(200);
    const body = await res.json<SuccessEnvelope<AdminProjectDetail>>();

    const pendingIds = body.data.pendingEvaluators.map((e) => e.evaluatorId);
    const uniquePendingIds = new Set(pendingIds);
    expect(pendingIds.length).toBe(uniquePendingIds.size);

    const emp1Entry = body.data.pendingEvaluators.find((e) => e.evaluatorId === emp1.id);
    expect(emp1Entry).toBeDefined();
    expect(emp1Entry?.pendingCount).toBe(3);
  });
});
