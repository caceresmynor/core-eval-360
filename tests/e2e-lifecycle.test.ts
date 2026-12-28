import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type {
  AdminProjectDetail,
  AdminProjectSummary,
  IssueProjectMagicLinksResult,
} from '../src/domain/services/admin-project-service';
import type { EvaluatorPortalPayload } from '../src/domain/services/evaluation-service';
import type { ImportSummary } from '../src/domain/services/import-service';
import type { Bindings } from '../src/infra/config';
import { ExcelSpreadsheetReader, ExcelSpreadsheetWriter } from '../src/infra/excel/excel-adapter';
import { AUTH, IMPORT_EXCEL_HEADERS } from '../src/shared/constants';
import type { SuccessEnvelope } from '../src/shared/envelope';
import { createTestApp, FIXED_NOW, testEnv } from './helpers';
import { createTestSqliteDb, type TestSqliteDb } from './sqlite-d1';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function makeMultipartFile(bytes: Uint8Array, filename: string): FormData {
  const form = new FormData();
  const copy = new Uint8Array(bytes);
  form.append('file', new File([copy.buffer], filename, { type: XLSX_MIME }));
  return form;
}

function extractSessionCookie(setCookieHeader: string | null): string {
  const match = /ce360_session=([^;]+)/.exec(setCookieHeader ?? '');
  return match?.[1] ? `${AUTH.sessionCookieName}=${match[1]}` : '';
}

async function loginWithMagicLink(
  app: ReturnType<typeof createTestApp>['app'],
  env: Bindings,
  email: string,
): Promise<{ cookie: string; rawToken: string; setCookieHeader: string }> {
  const reqRes = await app.request(
    '/api/auth/magic-link',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    },
    env,
  );
  expect(reqRes.status).toBe(200);
  const reqBody = await reqRes.json<SuccessEnvelope<{ previewUrl?: string }>>();
  const rawToken = new URL(reqBody.data.previewUrl ?? '').searchParams.get('token') ?? '';
  expect(rawToken.length).toBeGreaterThan(20);

  const verifyRes = await app.request(
    '/api/auth/verify',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: rawToken }),
    },
    env,
  );
  expect(verifyRes.status).toBe(200);
  const setCookieHeader = verifyRes.headers.get('set-cookie') ?? '';
  const cookie = extractSessionCookie(setCookieHeader);
  expect(cookie).toContain(`${AUTH.sessionCookieName}=`);
  return { cookie, rawToken, setCookieHeader };
}

describe('QA-01: Full E2E Lifecycle & Multi-Tenant/RBAC Negative Audit', () => {
  let db: TestSqliteDb;
  const writer = new ExcelSpreadsheetWriter();
  const reader = new ExcelSpreadsheetReader();

  beforeEach(() => {
    db = createTestSqliteDb({ migrate: true });
  });

  afterEach(() => {
    db.close();
  });

  it('executes full lifecycle: Import -> Magic Link -> Evaluate -> Formula Sanitization Export -> Audit Trail', async () => {
    const { app } = createTestApp();
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    // Seed Tenant A with competencies & questions
    const seedRes = await app.request('/api/dev/seed', { method: 'POST' }, env);
    expect(seedRes.status).toBe(200);

    // 1. Admin logs in and imports a real .xlsx file (twice for idempotency)
    const adminLogin = await loginWithMagicLink(app, env, 'admin@demo.example');
    const evaluatorEmail = 'e2e.evaluator@demo.example';
    const evaluateeEmail = 'e2e.evaluatee@demo.example';
    const projectName = 'Ciclo E2E 360 2026';

    const xlsxBytes = await writer.writeSheet('Import', [
      [...IMPORT_EXCEL_HEADERS],
      [
        evaluatorEmail,
        'Evaluador E2E',
        evaluateeEmail,
        'Evaluado E2E',
        projectName,
        'Organización Demo 360',
        'EMPLOYEE',
      ],
    ]);

    const firstImportRes = await app.request(
      '/api/import',
      {
        method: 'POST',
        headers: { Cookie: adminLogin.cookie },
        body: makeMultipartFile(xlsxBytes, 'e2e-batch.xlsx'),
      },
      env,
    );
    expect(firstImportRes.status).toBe(200);
    const firstImport = await firstImportRes.json<ImportSummary>();
    expect(firstImport).toMatchObject({
      success: true,
      totalRowsProcessed: 1,
      assignmentsCreated: 1,
      assignmentsSkipped: 0,
      usersCreated: 2,
      projectsCreated: 1,
      errors: [],
    });

    const secondImportRes = await app.request(
      '/api/import',
      {
        method: 'POST',
        headers: { Cookie: adminLogin.cookie },
        body: makeMultipartFile(xlsxBytes, 'e2e-batch.xlsx'),
      },
      env,
    );
    expect(secondImportRes.status).toBe(200);
    const secondImport = await secondImportRes.json<ImportSummary>();
    expect(secondImport).toMatchObject({
      success: true,
      assignmentsCreated: 0,
      assignmentsSkipped: 1,
      usersCreated: 0,
      projectsCreated: 0,
      errors: [],
    });

    // Locate the newly created project via Admin API
    const projectsRes = await app.request(
      '/api/admin/projects',
      { headers: { Cookie: adminLogin.cookie } },
      env,
    );
    expect(projectsRes.status).toBe(200);
    const projectsBody = await projectsRes.json<SuccessEnvelope<{ projects: AdminProjectSummary[] }>>();
    const e2eProject = projectsBody.data.projects.find((p) => p.name === projectName);
    expect(e2eProject).toBeDefined();
    if (!e2eProject) return;

    // 2. Admin issues Magic Links for pending evaluators on that project
    const issueRes = await app.request(
      `/api/admin/projects/${e2eProject.id}/magic-links`,
      {
        method: 'POST',
        headers: { Cookie: adminLogin.cookie },
      },
      env,
    );
    expect(issueRes.status).toBe(200);
    const issueBody = await issueRes.json<SuccessEnvelope<IssueProjectMagicLinksResult>>();
    expect(issueBody.data.issuedCount).toBe(1);
    const previewUrl = issueBody.data.links?.[0]?.previewUrl ?? '';
    const evaluatorToken = new URL(previewUrl).searchParams.get('token') ?? '';
    expect(evaluatorToken.length).toBeGreaterThan(20);

    // Evaluator verifies token and receives HttpOnly cookie
    const verifyRes = await app.request(
      '/api/auth/verify',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: evaluatorToken }),
      },
      env,
    );
    expect(verifyRes.status).toBe(200);
    const setCookieHeader = verifyRes.headers.get('set-cookie') ?? '';
    expect(setCookieHeader).toContain('HttpOnly');
    expect(setCookieHeader).toContain('SameSite=Lax');
    const evaluatorCookie = extractSessionCookie(setCookieHeader);

    // Evaluator loads portal
    const portalRes = await app.request('/api/me/evaluations', { headers: { Cookie: evaluatorCookie } }, env);
    expect(portalRes.status).toBe(200);
    const portalBody = await portalRes.json<SuccessEnvelope<EvaluatorPortalPayload>>();
    const portalProject = portalBody.data.projects.find((p) => p.id === e2eProject.id);
    expect(portalProject).toBeDefined();
    const assignment = portalProject?.assignments[0];
    expect(assignment).toBeDefined();
    if (!assignment) return;

    // 3. Evaluator saves draft including Excel Formula Injection attempt, then submits
    const maliciousText = '=HYPERLINK("http://evil.example")';
    const allQuestions = portalBody.data.competencies.flatMap((c) => c.questions);
    const draftPayload = allQuestions.map((q) =>
      q.type === 'RATING'
        ? { questionId: q.id, ratingValue: 6 }
        : { questionId: q.id, textValue: maliciousText },
    );

    const draftRes = await app.request(
      `/api/assignments/${assignment.id}/answers`,
      {
        method: 'PUT',
        headers: {
          Cookie: evaluatorCookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ answers: draftPayload }),
      },
      env,
    );
    expect(draftRes.status).toBe(200);

    const submitRes = await app.request(
      `/api/assignments/${assignment.id}/submit`,
      {
        method: 'POST',
        headers: { Cookie: evaluatorCookie },
      },
      env,
    );
    expect(submitRes.status).toBe(200);
    const submitBody = await submitRes.json<SuccessEnvelope<{ status: string }>>();
    expect(submitBody.data.status).toBe('COMPLETED');

    // 4. Admin verifies updated progress & exports real .xlsx with neutralized formula
    const detailRes = await app.request(
      `/api/admin/projects/${e2eProject.id}`,
      { headers: { Cookie: adminLogin.cookie } },
      env,
    );
    expect(detailRes.status).toBe(200);
    const detailBody = await detailRes.json<SuccessEnvelope<AdminProjectDetail>>();
    expect(detailBody.data.metrics).toEqual({
      totalAssignments: 1,
      completedAssignments: 1,
      pendingAssignments: 0,
      completionRate: 100,
    });

    const exportRes = await app.request(
      `/api/admin/projects/${e2eProject.id}/export?format=xlsx`,
      { headers: { Cookie: adminLogin.cookie } },
      env,
    );
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get('content-type')).toBe(XLSX_MIME);

    const exportedBytes = new Uint8Array(await exportRes.arrayBuffer());
    const sheetNames = await reader.readSheetNames(exportedBytes);
    expect(sheetNames).toEqual(['ResumenSeguimiento', 'Evaluaciones360']);
    const summaryRows = await reader.readSheetByName(exportedBytes, 'ResumenSeguimiento');
    expect(summaryRows.length).toBe(2); // 1 header + 1 assignment
    expect(summaryRows[1]?.[1]).toBe('Completada');
    const exportedRows = await reader.readSheetByName(exportedBytes, 'Evaluaciones360');
    expect(exportedRows.length).toBeGreaterThan(1);

    const flatCells = exportedRows.flat().map((cell) => String(cell ?? ''));
    expect(flatCells).toContain(`'${maliciousText}`);
    expect(flatCells).not.toContain(maliciousText);
    expect(flatCells).toContain('6');

    // 5. Verify audit_logs traceability without raw tokens or PII
    const logs = db.sqlite.prepare('SELECT action, metadata_json FROM audit_logs').all() as {
      action: string;
      metadata_json: string | null;
    }[];
    const actions = new Set(logs.map((l) => l.action));
    expect(actions.has('BULK_IMPORT_EXECUTED')).toBe(true);
    expect(actions.has('ADMIN_MAGIC_LINKS_ISSUED')).toBe(true);
    expect(actions.has('AUTH_LOGIN_SUCCESS')).toBe(true);
    expect(actions.has('ASSIGNMENT_SUBMITTED')).toBe(true);
    expect(actions.has('PROJECT_EXPORT_EXECUTED')).toBe(true);

    const serializedAudit = JSON.stringify(logs);
    expect(serializedAudit).not.toContain(adminLogin.rawToken);
    expect(serializedAudit).not.toContain(evaluatorToken);
    expect(serializedAudit).not.toContain(evaluatorEmail);
    expect(serializedAudit).not.toContain(evaluateeEmail);
    expect(serializedAudit).not.toContain(maliciousText);
  });

  it('blocks cross-tenant access for Tenant B ADMIN and enforces RBAC for EMPLOYEE', async () => {
    const { app } = createTestApp();
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    // Seed Tenant A
    await app.request('/api/dev/seed', { method: 'POST' }, env);

    // Provision Tenant B + Tenant B ADMIN directly in DB
    db.sqlite
      .prepare(
        `INSERT INTO tenants (id, name, slug, branding_json, created_at, updated_at)
         VALUES (?, ?, ?, NULL, ?, ?)`,
      )
      .run('tenant-b', 'Organización Rival B', 'tenant-b', FIXED_NOW, FIXED_NOW);
    db.sqlite
      .prepare(
        `INSERT INTO users (id, tenant_id, email, name, role, password_hash, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, NULL, 1, ?, ?)`,
      )
      .run('user-b-admin', 'tenant-b', 'admin@tenant-b.example', 'Admin B', 'ADMIN', FIXED_NOW, FIXED_NOW);

    const tenantAAdmin = await loginWithMagicLink(app, env, 'admin@demo.example');
    const tenantBAdmin = await loginWithMagicLink(app, env, 'admin@tenant-b.example');
    const tenantAEmployee = await loginWithMagicLink(app, env, 'employee1@demo.example');

    // Fetch Tenant A's project and one assignment ID
    const aProjectsRes = await app.request(
      '/api/admin/projects',
      { headers: { Cookie: tenantAAdmin.cookie } },
      env,
    );
    const aProjects = await aProjectsRes.json<SuccessEnvelope<{ projects: AdminProjectSummary[] }>>();
    const tenantAProjectId = aProjects.data.projects[0]?.id ?? '';
    expect(tenantAProjectId.length).toBeGreaterThan(0);

    const aDetailRes = await app.request(
      `/api/admin/projects/${tenantAProjectId}`,
      { headers: { Cookie: tenantAAdmin.cookie } },
      env,
    );
    const aDetail = await aDetailRes.json<SuccessEnvelope<AdminProjectDetail>>();
    const tenantAAssignmentId = aDetail.data.assignments[0]?.id ?? '';
    expect(tenantAAssignmentId.length).toBeGreaterThan(0);

    // --- Cross-Tenant Negative Matrix (Tenant B ADMIN -> Tenant A resources) ---
    const bListRes = await app.request(
      '/api/admin/projects',
      { headers: { Cookie: tenantBAdmin.cookie } },
      env,
    );
    expect(bListRes.status).toBe(200);
    const bList = await bListRes.json<SuccessEnvelope<{ projects: AdminProjectSummary[] }>>();
    expect(bList.data.projects).toHaveLength(0);

    const bDetailRes = await app.request(
      `/api/admin/projects/${tenantAProjectId}`,
      { headers: { Cookie: tenantBAdmin.cookie } },
      env,
    );
    expect(bDetailRes.status).toBe(404);

    const bMagicLinksRes = await app.request(
      `/api/admin/projects/${tenantAProjectId}/magic-links`,
      { method: 'POST', headers: { Cookie: tenantBAdmin.cookie } },
      env,
    );
    expect(bMagicLinksRes.status).toBe(404);

    const bExportXlsxRes = await app.request(
      `/api/admin/projects/${tenantAProjectId}/export?format=xlsx`,
      { headers: { Cookie: tenantBAdmin.cookie } },
      env,
    );
    expect(bExportXlsxRes.status).toBe(404);

    const bExportJsonRes = await app.request(
      `/api/admin/projects/${tenantAProjectId}/export?format=json`,
      { headers: { Cookie: tenantBAdmin.cookie } },
      env,
    );
    expect(bExportJsonRes.status).toBe(404);

    const bDraftRes = await app.request(
      `/api/assignments/${tenantAAssignmentId}/answers`,
      {
        method: 'PUT',
        headers: { Cookie: tenantBAdmin.cookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: [{ questionId: 'any-q', ratingValue: 5 }] }),
      },
      env,
    );
    expect(bDraftRes.status).toBe(404);

    const bSubmitRes = await app.request(
      `/api/assignments/${tenantAAssignmentId}/submit`,
      { method: 'POST', headers: { Cookie: tenantBAdmin.cookie } },
      env,
    );
    expect(bSubmitRes.status).toBe(404);

    // Tenant B ADMIN attempting to import rows targeting Tenant A's TenantName
    const crossTenantBytes = await writer.writeSheet('CrossTenant', [
      [...IMPORT_EXCEL_HEADERS],
      [
        'attacker@tenant-b.example',
        'Atacante',
        'victim@tenant-b.example',
        'Víctima',
        'Proyecto Inyectado',
        'Organización Demo 360',
        'EMPLOYEE',
      ],
    ]);
    const bImportRes = await app.request(
      '/api/import',
      {
        method: 'POST',
        headers: { Cookie: tenantBAdmin.cookie },
        body: makeMultipartFile(crossTenantBytes, 'cross-tenant.xlsx'),
      },
      env,
    );
    expect(bImportRes.status).toBe(207);
    const bImportBody = await bImportRes.json<ImportSummary>();
    expect(bImportBody.assignmentsCreated).toBe(0);
    expect(bImportBody.errors[0]?.code).toBe('CROSS_TENANT_FORBIDDEN');

    // --- RBAC Negative Matrix (Tenant A EMPLOYEE -> Admin & Import endpoints) ---
    const empProjectsRes = await app.request(
      '/api/admin/projects',
      { headers: { Cookie: tenantAEmployee.cookie } },
      env,
    );
    expect(empProjectsRes.status).toBe(403);

    const empExportRes = await app.request(
      `/api/admin/projects/${tenantAProjectId}/export?format=xlsx`,
      { headers: { Cookie: tenantAEmployee.cookie } },
      env,
    );
    expect(empExportRes.status).toBe(403);

    const empMagicLinksRes = await app.request(
      `/api/admin/projects/${tenantAProjectId}/magic-links`,
      { method: 'POST', headers: { Cookie: tenantAEmployee.cookie } },
      env,
    );
    expect(empMagicLinksRes.status).toBe(403);

    const empTemplateRes = await app.request(
      '/api/import/template',
      { headers: { Cookie: tenantAEmployee.cookie } },
      env,
    );
    expect(empTemplateRes.status).toBe(403);

    const empImportRes = await app.request(
      '/api/import',
      {
        method: 'POST',
        headers: { Cookie: tenantAEmployee.cookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: [] }),
      },
      env,
    );
    expect(empImportRes.status).toBe(403);
  });
});
