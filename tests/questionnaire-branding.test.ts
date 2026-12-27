import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  CreateProjectResult,
  ProjectQuestionnaireDto,
  QuestionnaireCompetencyDto,
  QuestionnaireQuestionDto,
} from '../src/domain/services/questionnaire-service';
import type { Bindings } from '../src/infra/config';
import { AUTH } from '../src/shared/constants';
import type { Project } from '../src/shared/entities';
import type { ErrorEnvelope, SuccessEnvelope } from '../src/shared/envelope';
import type { TenantBranding } from '../src/shared/types';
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

describe('CFG-01: Project Lifecycle, Questionnaire Builder & Live White-Label Branding', () => {
  let sqlite: TestSqliteDb;
  let env: Bindings;

  beforeEach(() => {
    sqlite = createTestSqliteDb();
    env = testEnv({ DB: sqlite.d1, DEMO_MODE: 'true', EMAIL_MODE: 'preview' });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    sqlite.close();
  });

  it('creates projects (with/without standard template), manages lifecycle DRAFT -> ACTIVE -> CLOSED, and blocks answers on CLOSED projects', async () => {
    const { app } = createTestApp();

    // Seed demo tenant + users + 1 active project with pending assignments
    const seedRes = await app.request('/api/dev/seed', { method: 'POST' }, env);
    expect(seedRes.status).toBe(200);

    const adminCookie = await loginAs(app, env, 'admin@demo.example');
    const emp1Cookie = await loginAs(app, env, 'employee1@demo.example');

    // Create a brand new project in DRAFT status without duplicating existing standard competencies
    const createRes = await app.request(
      '/api/admin/projects',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          name: 'Ciclo Liderazgo Q3 2026',
          description: 'Evaluación trimestral de gerentes',
          status: 'DRAFT',
          loadStandardTemplate: true,
        }),
      },
      env,
    );
    expect(createRes.status).toBe(201);
    const created = await createRes.json<SuccessEnvelope<CreateProjectResult>>();
    expect(created.data.project.name).toBe('Ciclo Liderazgo Q3 2026');
    expect(created.data.project.status).toBe('DRAFT');
    // Demo seed already populated the 5 standard competencies & 12 questions (idempotent reuse)
    expect(created.data.templateLoaded.competenciesCreated).toBe(0);
    expect(created.data.templateLoaded.questionsCreated).toBe(0);

    // Duplicate project name -> 409 Conflict
    const dupRes = await app.request(
      '/api/admin/projects',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ name: 'Ciclo Liderazgo Q3 2026' }),
      },
      env,
    );
    expect(dupRes.status).toBe(409);

    // Transition DRAFT -> ACTIVE -> CLOSED
    const activateRes = await app.request(
      `/api/admin/projects/${created.data.project.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ status: 'ACTIVE', description: 'Actualizado' }),
      },
      env,
    );
    expect(activateRes.status).toBe(200);
    const activated = await activateRes.json<SuccessEnvelope<{ project: Project }>>();
    expect(activated.data.project.status).toBe('ACTIVE');

    // Find the seeded active project and emp1's pending assignment
    const evalsRes = await app.request('/api/me/evaluations', { headers: { Cookie: emp1Cookie } }, env);
    expect(evalsRes.status).toBe(200);
    const evals = await evalsRes.json<
      SuccessEnvelope<{
        competencies: { questions: { id: string; type: string }[] }[];
        projects: { id: string; assignments: { id: string; status: string }[] }[];
      }>
    >();
    const demoProject = evals.data.projects[0];
    const pendingAsgn = demoProject?.assignments.find((a) => a.status === 'PENDING');
    const firstRatingQ = evals.data.competencies[0]?.questions.find((q) => q.type === 'RATING');
    expect(demoProject).toBeDefined();
    expect(pendingAsgn).toBeDefined();
    expect(firstRatingQ).toBeDefined();

    // Close the demo project
    const closeRes = await app.request(
      `/api/admin/projects/${demoProject?.id ?? ''}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ status: 'CLOSED' }),
      },
      env,
    );
    expect(closeRes.status).toBe(200);

    // Evaluator attempting to save draft or submit on a CLOSED project must receive 409 Conflict
    const saveClosedRes = await app.request(
      `/api/assignments/${pendingAsgn?.id ?? ''}/answers`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: emp1Cookie },
        body: JSON.stringify({
          answers: [{ questionId: firstRatingQ?.id ?? '', ratingValue: 6 }],
        }),
      },
      env,
    );
    expect(saveClosedRes.status).toBe(409);

    const submitClosedRes = await app.request(
      `/api/assignments/${pendingAsgn?.id ?? ''}/submit`,
      {
        method: 'POST',
        headers: { Cookie: emp1Cookie },
      },
      env,
    );
    expect(submitClosedRes.status).toBe(409);
  });

  it('preloads 5 executive competencies and 12 questions when loadStandardTemplate=true on a fresh tenant', async () => {
    const { app } = createTestApp();
    // Create a clean tenant without competencies
    sqlite.sqlite.exec(`
      INSERT INTO tenants (id, name, slug, branding_json, created_at, updated_at)
      VALUES ('t-fresh', 'Empresa Nueva', 'empresa-nueva', NULL, ${String(FIXED_NOW)}, ${String(FIXED_NOW)});
      INSERT INTO users (id, tenant_id, email, name, role, is_active, created_at, updated_at)
      VALUES ('u-fresh-admin', 't-fresh', 'admin@nueva.example', 'Admin Nueva', 'ADMIN', 1, ${String(FIXED_NOW)}, ${String(FIXED_NOW)});
    `);

    const freshAdminCookie = await loginAs(app, env, 'admin@nueva.example');

    const res = await app.request(
      '/api/admin/projects',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: freshAdminCookie },
        body: JSON.stringify({
          name: 'Primera Evaluación 360°',
          status: 'ACTIVE',
          loadStandardTemplate: true,
        }),
      },
      env,
    );
    expect(res.status).toBe(201);
    const body = await res.json<SuccessEnvelope<CreateProjectResult>>();
    expect(body.data.templateLoaded.competenciesCreated).toBe(5);
    expect(body.data.templateLoaded.questionsCreated).toBe(12);

    const qRes = await app.request(
      `/api/admin/projects/${body.data.project.id}/questionnaire`,
      { headers: { Cookie: freshAdminCookie } },
      env,
    );
    expect(qRes.status).toBe(200);
    const qBody = await qRes.json<SuccessEnvelope<ProjectQuestionnaireDto>>();
    expect(qBody.data.totalCompetencies).toBe(5);
    expect(qBody.data.totalQuestions).toBe(12);
    expect(qBody.data.competencies.every((c) => !c.hasAnswers)).toBe(true);
  });

  it('supports full Competency/Question CRUD and protects answered items with 409 Conflict', async () => {
    const { app } = createTestApp();
    await app.request('/api/dev/seed', { method: 'POST' }, env);
    const adminCookie = await loginAs(app, env, 'admin@demo.example');

    const projectsRes = await app.request('/api/admin/projects', { headers: { Cookie: adminCookie } }, env);
    const projectsBody = await projectsRes.json<SuccessEnvelope<{ projects: { id: string }[] }>>();
    const projectId = projectsBody.data.projects[0]?.id ?? '';

    const qRes = await app.request(
      `/api/admin/projects/${projectId}/questionnaire`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(qRes.status).toBe(200);
    const initial = await qRes.json<SuccessEnvelope<ProjectQuestionnaireDto>>();
    expect(initial.data.totalCompetencies).toBe(5);
    expect(initial.data.totalQuestions).toBe(12);

    // Existing seeded competency & question already have answers -> protected!
    const answeredComp = initial.data.competencies[0];
    const answeredQ = answeredComp?.questions[0];
    expect(answeredComp?.hasAnswers).toBe(true);
    expect(answeredQ?.hasAnswers).toBe(true);

    // Deleting answered competency -> 409 Conflict
    const delAnsweredComp = await app.request(
      `/api/admin/projects/${projectId}/competencies/${answeredComp?.id ?? ''}`,
      { method: 'DELETE', headers: { Cookie: adminCookie } },
      env,
    );
    expect(delAnsweredComp.status).toBe(409);

    // Deleting answered question -> 409 Conflict
    const delAnsweredQ = await app.request(
      `/api/admin/projects/${projectId}/questions/${answeredQ?.id ?? ''}`,
      { method: 'DELETE', headers: { Cookie: adminCookie } },
      env,
    );
    expect(delAnsweredQ.status).toBe(409);

    // Changing scale or type of answered question -> 409 Conflict
    const changeScaleAnswered = await app.request(
      `/api/admin/projects/${projectId}/questions/${answeredQ?.id ?? ''}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ scaleMin: 1, scaleMax: 5 }),
      },
      env,
    );
    expect(changeScaleAnswered.status).toBe(409);

    // Updating only prompt on answered question -> 200 OK
    const editPromptAnswered = await app.request(
      `/api/admin/projects/${projectId}/questions/${answeredQ?.id ?? ''}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ prompt: `${answeredQ?.prompt ?? ''} (actualizada)` }),
      },
      env,
    );
    expect(editPromptAnswered.status).toBe(200);

    // Create new competency -> 201
    const createCompRes = await app.request(
      `/api/admin/projects/${projectId}/competencies`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          name: 'Innovación Continua',
          description: 'Propone mejoras prácticas.',
        }),
      },
      env,
    );
    expect(createCompRes.status).toBe(201);
    const createdComp =
      await createCompRes.json<SuccessEnvelope<{ competency: QuestionnaireCompetencyDto }>>();
    const compId = createdComp.data.competency.id;

    // Edit new competency -> 200
    const patchCompRes = await app.request(
      `/api/admin/projects/${projectId}/competencies/${compId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ name: 'Innovación y Mejora', sortOrder: 6 }),
      },
      env,
    );
    expect(patchCompRes.status).toBe(200);

    // Create SCALE 1-5 question -> 201
    const createScaleQRes = await app.request(
      `/api/admin/projects/${projectId}/competencies/${compId}/questions`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          prompt: 'Propone experimentos medibles para optimizar procesos clave.',
          type: 'SCALE',
          scaleMin: 1,
          scaleMax: 5,
          required: true,
        }),
      },
      env,
    );
    expect(createScaleQRes.status).toBe(201);
    const scaleQ = await createScaleQRes.json<SuccessEnvelope<{ question: QuestionnaireQuestionDto }>>();
    expect(scaleQ.data.question.type).toBe('SCALE');
    expect(scaleQ.data.question.scaleMax).toBe(5);

    // Invalid scale range (1-9) -> 400
    const badScaleRes = await app.request(
      `/api/admin/projects/${projectId}/competencies/${compId}/questions`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          prompt: 'Pregunta con escala inválida para validación.',
          type: 'SCALE',
          scaleMin: 1,
          scaleMax: 6,
        }),
      },
      env,
    );
    expect(badScaleRes.status).toBe(400);

    // Create TEXT question -> 201
    const createTextQRes = await app.request(
      `/api/admin/projects/${projectId}/competencies/${compId}/questions`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          prompt: 'Describe un ejemplo reciente de mejora impulsada por esta persona.',
          type: 'TEXT',
          required: false,
        }),
      },
      env,
    );
    expect(createTextQRes.status).toBe(201);
    const textQ = await createTextQRes.json<SuccessEnvelope<{ question: QuestionnaireQuestionDto }>>();
    expect(textQ.data.question.type).toBe('TEXT');
    expect(textQ.data.question.required).toBe(false);

    // Delete unanswered question -> 200
    const delQRes = await app.request(
      `/api/admin/projects/${projectId}/questions/${textQ.data.question.id}`,
      { method: 'DELETE', headers: { Cookie: adminCookie } },
      env,
    );
    expect(delQRes.status).toBe(200);

    // Delete unanswered competency (with 1 remaining unanswered question) -> 200
    const delCompRes = await app.request(
      `/api/admin/projects/${projectId}/competencies/${compId}`,
      { method: 'DELETE', headers: { Cookie: adminCookie } },
      env,
    );
    expect(delCompRes.status).toBe(200);
  });

  it('persists live White-Label branding, exposes it on /auth/me, and reflects palette hex in Resend HTML emails', async () => {
    const { app } = createTestApp();
    await app.request('/api/dev/seed', { method: 'POST' }, env);
    const adminCookie = await loginAs(app, env, 'admin@demo.example');

    // Initial defaults
    const getRes = await app.request('/api/admin/branding', { headers: { Cookie: adminCookie } }, env);
    expect(getRes.status).toBe(200);
    const initial = await getRes.json<SuccessEnvelope<{ branding: TenantBranding }>>();
    expect(initial.data.branding).toEqual({
      organizationName: 'Organización Demo 360',
      subtitle: 'Evaluación 360°',
      badgeText: '360',
      themePalette: 'blue',
    });

    // Reject invalid palette & invalid badgeText via Zod
    const invalidRes = await app.request(
      '/api/admin/branding',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          organizationName: 'Horizonte Corp',
          subtitle: 'Talento 360',
          badgeText: 'BAD-!',
          themePalette: 'neon',
        }),
      },
      env,
    );
    expect(invalidRes.status).toBe(400);

    // Save valid Emerald branding
    const patchRes = await app.request(
      '/api/admin/branding',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          organizationName: 'Horizonte Talento',
          subtitle: 'Desarrollo Ejecutivo 360°',
          badgeText: 'HT',
          themePalette: 'emerald',
        }),
      },
      env,
    );
    expect(patchRes.status).toBe(200);
    const updated = await patchRes.json<SuccessEnvelope<{ branding: TenantBranding }>>();
    expect(updated.data.branding).toEqual({
      organizationName: 'Horizonte Talento',
      subtitle: 'Desarrollo Ejecutivo 360°',
      badgeText: 'HT',
      themePalette: 'emerald',
    });

    // /api/auth/me immediately returns updated branding
    const meRes = await app.request('/api/auth/me', { headers: { Cookie: adminCookie } }, env);
    expect(meRes.status).toBe(200);
    const meBody =
      await meRes.json<SuccessEnvelope<{ tenant: { name: string; branding: TenantBranding } }>>();
    expect(meBody.data.tenant.name).toBe('Horizonte Talento');
    expect(meBody.data.tenant.branding.themePalette).toBe('emerald');
    expect(meBody.data.tenant.branding.badgeText).toBe('HT');

    // Resend HTML email reflects Emerald hex (#059669) and Horizonte Talento
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'email_123' }), { status: 200 }));

    const resendEnv = testEnv({
      DB: sqlite.d1,
      DEMO_MODE: 'true',
      EMAIL_MODE: 'resend',
      RESEND_API_KEY: 're_test_key',
    });

    const mailRes = await app.request(
      '/api/auth/magic-link',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'employee1@demo.example' }),
      },
      resendEnv,
    );
    expect(mailRes.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const callInit = fetchSpy.mock.calls[0]?.[1];
    const bodyText = typeof callInit?.body === 'string' ? callInit.body : '{}';
    const sentPayload = JSON.parse(bodyText) as { html?: string; subject?: string };
    expect(sentPayload.subject).toContain('Horizonte Talento');
    expect(sentPayload.html).toContain('#059669');
    expect(sentPayload.html).toContain('Horizonte Talento');
  });

  it('enforces RBAC (MANAGER/EMPLOYEE -> 403), Multi-Tenant isolation (Tenant B -> 404), and zero-PII audit logs', async () => {
    const { app } = createTestApp();
    await app.request('/api/dev/seed', { method: 'POST' }, env);

    const adminACookie = await loginAs(app, env, 'admin@demo.example');
    const managerACookie = await loginAs(app, env, 'manager@demo.example');
    const empACookie = await loginAs(app, env, 'employee1@demo.example');

    const projectsARes = await app.request('/api/admin/projects', { headers: { Cookie: adminACookie } }, env);
    const projectsABody = await projectsARes.json<SuccessEnvelope<{ projects: { id: string }[] }>>();
    const projectAId = projectsABody.data.projects[0]?.id ?? '';

    // RBAC: MANAGER and EMPLOYEE get 403 on all CFG-01 endpoints
    for (const cookie of [managerACookie, empACookie]) {
      const r1 = await app.request(
        '/api/admin/projects',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookie },
          body: JSON.stringify({ name: 'No autorizado' }),
        },
        env,
      );
      expect(r1.status).toBe(403);

      const r2 = await app.request(
        `/api/admin/projects/${projectAId}/questionnaire`,
        { headers: { Cookie: cookie } },
        env,
      );
      expect(r2.status).toBe(403);

      const r3 = await app.request('/api/admin/branding', { headers: { Cookie: cookie } }, env);
      expect(r3.status).toBe(403);
    }

    // Create Tenant B with its own ADMIN
    sqlite.sqlite.exec(`
      INSERT INTO tenants (id, name, slug, branding_json, created_at, updated_at)
      VALUES ('tenant-b', 'Tenant B Corp', 'tenant-b', NULL, ${String(FIXED_NOW)}, ${String(FIXED_NOW)});
      INSERT INTO users (id, tenant_id, email, name, role, is_active, created_at, updated_at)
      VALUES ('admin-b', 'tenant-b', 'admin@tenantb.example', 'Admin B', 'ADMIN', 1, ${String(FIXED_NOW)}, ${String(FIXED_NOW)});
    `);
    const adminBCookie = await loginAs(app, env, 'admin@tenantb.example');

    // Cross-tenant attempts from Tenant B ADMIN against Tenant A project must return 404
    const crossGetQ = await app.request(
      `/api/admin/projects/${projectAId}/questionnaire`,
      { headers: { Cookie: adminBCookie } },
      env,
    );
    expect(crossGetQ.status).toBe(404);

    const crossPatchProj = await app.request(
      `/api/admin/projects/${projectAId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminBCookie },
        body: JSON.stringify({ status: 'CLOSED' }),
      },
      env,
    );
    expect(crossPatchProj.status).toBe(404);
    const errBody = await crossPatchProj.json<ErrorEnvelope>();
    expect(errBody.success).toBe(false);

    // Tenant B updating branding only affects Tenant B
    await app.request(
      '/api/admin/branding',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminBCookie },
        body: JSON.stringify({
          organizationName: 'Tenant B Renovado',
          subtitle: 'Portal B',
          badgeText: 'TB',
          themePalette: 'rose',
        }),
      },
      env,
    );

    const brandingARes = await app.request('/api/admin/branding', { headers: { Cookie: adminACookie } }, env);
    const brandingA = await brandingARes.json<SuccessEnvelope<{ branding: TenantBranding }>>();
    expect(brandingA.data.branding.organizationName).toBe('Organización Demo 360');
    expect(brandingA.data.branding.themePalette).toBe('blue');

    // Verify audit logs contain zero PII (no emails)
    const auditRows = sqlite.sqlite.prepare('SELECT action, metadata_json FROM audit_logs').all() as {
      action: string;
      metadata_json: string | null;
    }[];
    expect(auditRows.some((r) => r.action === 'ADMIN_BRANDING_UPDATED')).toBe(true);
    for (const row of auditRows) {
      expect(row.metadata_json ?? '').not.toContain('@');
      expect(row.metadata_json ?? '').not.toContain('admin@');
    }
  });
});
