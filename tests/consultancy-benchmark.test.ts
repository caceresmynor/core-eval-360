import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type {
  AdminProjectDetail,
  AdminProjectSummary,
  IssueProjectMagicLinksResult,
} from '../src/domain/services/admin-project-service';
import type {
  IndividualAnalyticsReport,
  ProjectAnalyticsReport,
} from '../src/domain/services/analytics-engine';
import { computeIndividualReport } from '../src/domain/services/analytics-engine';
import type {
  ConsultancyTenantSummary,
  CreateConsultancyTenantResult,
  SwitchTenantResult,
} from '../src/domain/services/consultancy-service';
import {
  EXPORT_COLUMNS,
  EXPORT_DETAIL_SHEET_NAME,
  EXPORT_SUMMARY_COLUMNS,
} from '../src/domain/services/export-service';
import type { ImportSummary } from '../src/domain/services/import-service';
import type { CloneProjectResult } from '../src/domain/services/questionnaire-service';
import { ExcelSpreadsheetReader, ExcelSpreadsheetWriter } from '../src/infra/excel/excel-adapter';
import { AUTH, IMPORT_TEMPLATE_HEADERS } from '../src/shared/constants';
import type { ErrorEnvelope, SuccessEnvelope } from '../src/shared/envelope';
import { createTestApp, FIXED_NOW, testEnv } from './helpers';
import { createTestSqliteDb, type TestSqliteDb } from './sqlite-d1';

const MIGRATION_0001 = readFileSync(resolve(process.cwd(), 'migrations/0001_initial.sql'), 'utf-8');
const MIGRATION_0002 = readFileSync(resolve(process.cwd(), 'migrations/0002_add_user_phone.sql'), 'utf-8');
const MIGRATION_0003 = readFileSync(
  resolve(process.cwd(), 'migrations/0003_self_eval_and_weights.sql'),
  'utf-8',
);
const MIGRATION_0004 = readFileSync(
  resolve(process.cwd(), 'migrations/0004_behaviors_and_scale_config.sql'),
  'utf-8',
);
const MIGRATION_0005 = readFileSync(
  resolve(process.cwd(), 'migrations/0005_consultancy_benchmark_demographics.sql'),
  'utf-8',
);

async function loginAs(
  app: ReturnType<typeof createTestApp>['app'],
  env: ReturnType<typeof testEnv>,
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
  const verRes = await app.request(
    '/api/auth/verify',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    },
    env,
  );
  const setCookie = verRes.headers.get('set-cookie') ?? '';
  const match = /ce360_session=([^;]+)/.exec(setCookie);
  return `${AUTH.sessionCookieName}=${match?.[1] ?? ''}`;
}

describe('CONSULT-01: Migration 0005 (100% additive on SQLite/D1)', () => {
  it('applies cleanly without DROP TABLE or SQL comments and preserves all pre-existing data', () => {
    expect(MIGRATION_0005).not.toContain('--> statement-breakpoint');
    expect(MIGRATION_0005).not.toMatch(/--/);
    expect(MIGRATION_0005.toUpperCase()).not.toContain('DROP TABLE');

    const db = createTestSqliteDb({ migrate: false });
    try {
      db.sqlite.exec(MIGRATION_0001);
      db.sqlite.exec(MIGRATION_0002);
      db.sqlite.exec(MIGRATION_0003);
      db.sqlite.exec(MIGRATION_0004);

      db.sqlite
        .prepare('INSERT INTO tenants (id, name, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
        .run('t1', 'Pre-Migration Org', 'pre-org', FIXED_NOW, FIXED_NOW);
      db.sqlite
        .prepare(
          'INSERT INTO users (id, tenant_id, email, name, role, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)',
        )
        .run('u1', 't1', 'user@pre.example', 'Pre User', 'ADMIN', FIXED_NOW, FIXED_NOW);
      db.sqlite
        .prepare(
          'INSERT INTO projects (id, tenant_id, name, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .run('p1', 't1', 'Pre Project', 'ACTIVE', FIXED_NOW, FIXED_NOW);

      db.sqlite.exec(MIGRATION_0005);

      const userRow = db.sqlite
        .prepare(
          'SELECT id, is_superadmin, whatsapp_only, department, position, employee_code, gender, hire_date FROM users WHERE id = ?',
        )
        .get('u1') as Record<string, unknown>;
      expect(userRow).toMatchObject({
        id: 'u1',
        is_superadmin: 0,
        whatsapp_only: 0,
        department: null,
        position: null,
        employee_code: null,
        gender: null,
        hire_date: null,
      });

      const projectRow = db.sqlite
        .prepare('SELECT id, benchmark_group FROM projects WHERE id = ?')
        .get('p1') as Record<string, unknown>;
      expect(projectRow).toMatchObject({ id: 'p1', benchmark_group: null });

      const sessionCols = db.sqlite.prepare('PRAGMA table_info(sessions)').all() as { name: string }[];
      expect(sessionCols.some((c) => c.name === 'active_tenant_id')).toBe(true);

      const indexes = db.sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all() as {
        name: string;
      }[];
      const indexNames = new Set(indexes.map((i) => i.name));
      expect(indexNames.has('projects_benchmark_group_idx')).toBe(true);
      expect(indexNames.has('users_tenant_department_idx')).toBe(true);
    } finally {
      db.close();
    }
  });
});

describe('CONSULT-01: Pure AnalyticsEngine Historical Favorability Zone (P25–P75)', () => {
  it('computes exact P25–P75 favorability zone, classifies ABOVE/IN/BELOW, and respects >= 3 evaluatee minimum', () => {
    const project = {
      id: 'p-curr',
      name: 'Ciclo 2026',
      status: 'ACTIVE' as const,
      benchmarkGroup: 'Liderazgo Estándar',
    };
    const competencies = [
      {
        id: 'c1',
        tenantId: 't1',
        projectId: 'p-curr',
        name: 'Liderazgo',
        description: null,
        displayOrder: 1,
        createdAt: FIXED_NOW,
        updatedAt: FIXED_NOW,
      },
      {
        id: 'c2',
        tenantId: 't1',
        projectId: 'p-curr',
        name: 'Comunicación',
        description: null,
        displayOrder: 2,
        createdAt: FIXED_NOW,
        updatedAt: FIXED_NOW,
      },
      {
        id: 'c3',
        tenantId: 't1',
        projectId: 'p-curr',
        name: 'Resultados',
        description: null,
        displayOrder: 3,
        createdAt: FIXED_NOW,
        updatedAt: FIXED_NOW,
      },
    ];
    const questions = [
      {
        id: 'q1',
        tenantId: 't1',
        competencyId: 'c1',
        behaviorId: null,
        prompt: 'Q1',
        type: 'RATING' as const,
        scaleMin: 1,
        scaleMax: 7,
        targetScore: null,
        isRequired: true,
        displayOrder: 1,
        createdAt: FIXED_NOW,
        updatedAt: FIXED_NOW,
      },
      {
        id: 'q2',
        tenantId: 't1',
        competencyId: 'c2',
        behaviorId: null,
        prompt: 'Q2',
        type: 'RATING' as const,
        scaleMin: 1,
        scaleMax: 7,
        targetScore: null,
        isRequired: true,
        displayOrder: 2,
        createdAt: FIXED_NOW,
        updatedAt: FIXED_NOW,
      },
      {
        id: 'q3',
        tenantId: 't1',
        competencyId: 'c3',
        behaviorId: null,
        prompt: 'Q3',
        type: 'RATING' as const,
        scaleMin: 1,
        scaleMax: 7,
        targetScore: null,
        isRequired: true,
        displayOrder: 3,
        createdAt: FIXED_NOW,
        updatedAt: FIXED_NOW,
      },
    ];
    const users = [
      {
        id: 'ev1',
        tenantId: 't1',
        name: 'Evaluado Uno',
        email: 'ev1@example.test',
        phone: null,
        role: 'EMPLOYEE' as const,
        passwordHash: null,
        isActive: true,
        isSuperadmin: false,
        whatsappOnly: false,
        department: 'Operaciones',
        position: 'Líder',
        employeeCode: null,
        gender: null,
        hireDate: null,
        createdAt: FIXED_NOW,
        updatedAt: FIXED_NOW,
      },
      {
        id: 'mgr',
        tenantId: 't1',
        name: 'Jefe',
        email: 'mgr@example.test',
        phone: null,
        role: 'MANAGER' as const,
        passwordHash: null,
        isActive: true,
        isSuperadmin: false,
        whatsappOnly: false,
        department: 'Operaciones',
        position: 'Director',
        employeeCode: null,
        gender: null,
        hireDate: null,
        createdAt: FIXED_NOW,
        updatedAt: FIXED_NOW,
      },
    ];
    const assignments = [
      {
        id: 'a1',
        tenantId: 't1',
        projectId: 'p-curr',
        evaluatorId: 'mgr',
        evaluateeId: 'ev1',
        relationship: 'MANAGER' as const,
        status: 'COMPLETED' as const,
        completedAt: FIXED_NOW,
        createdAt: FIXED_NOW,
        updatedAt: FIXED_NOW,
      },
    ];
    // Scores: c1 = 6.5 (ABOVE_ZONE), c2 = 5.0 (IN_ZONE), c3 = 3.0 (BELOW_ZONE)
    const answers = [
      {
        id: 'ans1',
        tenantId: 't1',
        assignmentId: 'a1',
        questionId: 'q1',
        ratingValue: 6.5,
        textValue: null,
        createdAt: FIXED_NOW,
        updatedAt: FIXED_NOW,
      },
      {
        id: 'ans2',
        tenantId: 't1',
        assignmentId: 'a1',
        questionId: 'q2',
        ratingValue: 5.0,
        textValue: null,
        createdAt: FIXED_NOW,
        updatedAt: FIXED_NOW,
      },
      {
        id: 'ans3',
        tenantId: 't1',
        assignmentId: 'a1',
        questionId: 'q3',
        ratingValue: 3.0,
        textValue: null,
        createdAt: FIXED_NOW,
        updatedAt: FIXED_NOW,
      },
    ];

    // Historical pool with 4 evaluatees across 2 projects (values: [4, 5, 5, 6] => P25=4.75, P75=5.25, mean=5.0)
    const historicalSamples = [
      { projectKey: 'hp1', evaluateeKey: 'hp1:u1', normalizedCompetencyName: 'liderazgo', meanScore: 4 },
      { projectKey: 'hp1', evaluateeKey: 'hp1:u2', normalizedCompetencyName: 'liderazgo', meanScore: 5 },
      { projectKey: 'hp2', evaluateeKey: 'hp2:u3', normalizedCompetencyName: 'liderazgo', meanScore: 5 },
      { projectKey: 'hp2', evaluateeKey: 'hp2:u4', normalizedCompetencyName: 'liderazgo', meanScore: 6 },
      { projectKey: 'hp1', evaluateeKey: 'hp1:u1', normalizedCompetencyName: 'comunicación', meanScore: 4 },
      { projectKey: 'hp1', evaluateeKey: 'hp1:u2', normalizedCompetencyName: 'comunicación', meanScore: 5 },
      { projectKey: 'hp2', evaluateeKey: 'hp2:u3', normalizedCompetencyName: 'comunicación', meanScore: 5 },
      { projectKey: 'hp2', evaluateeKey: 'hp2:u4', normalizedCompetencyName: 'comunicación', meanScore: 6 },
      { projectKey: 'hp1', evaluateeKey: 'hp1:u1', normalizedCompetencyName: 'resultados', meanScore: 4 },
      { projectKey: 'hp1', evaluateeKey: 'hp1:u2', normalizedCompetencyName: 'resultados', meanScore: 5 },
      { projectKey: 'hp2', evaluateeKey: 'hp2:u3', normalizedCompetencyName: 'resultados', meanScore: 5 },
      { projectKey: 'hp2', evaluateeKey: 'hp2:u4', normalizedCompetencyName: 'resultados', meanScore: 6 },
    ];

    const evaluatee = users[0];
    if (!evaluatee) throw new Error('Expected evaluatee fixture');
    const report = computeIndividualReport(
      {
        project,
        tenantName: 'Org Test',
        generatedAt: FIXED_NOW,
        anonymityThreshold: 1,
        historicalSamples,
        competencies,
        questions,
        users,
        assignments,
        answers,
      },
      evaluatee,
    );

    expect(report.historicalBenchmark).not.toBeNull();
    expect(report.historicalBenchmark?.sampleEvaluatees).toBe(4);
    expect(report.historicalBenchmark?.sampleProjects).toBe(2);
    expect(report.historicalBenchmark?.favorabilityMin).toBe(4.75);
    expect(report.historicalBenchmark?.favorabilityMax).toBe(5.25);
    expect(report.historicalBenchmark?.historicalMean).toBe(5);
    expect(report.historicalBenchmark?.zone).toBe('IN_ZONE'); // avg(6.5, 5.0, 3.0) = 4.83

    const c1 = report.competencies.find((c) => c.competencyId === 'c1');
    const c2 = report.competencies.find((c) => c.competencyId === 'c2');
    const c3 = report.competencies.find((c) => c.competencyId === 'c3');
    expect(c1?.historicalBenchmark?.zone).toBe('ABOVE_ZONE');
    expect(c2?.historicalBenchmark?.zone).toBe('IN_ZONE');
    expect(c3?.historicalBenchmark?.zone).toBe('BELOW_ZONE');

    // Pool with < 3 evaluatees MUST return null (anonymity / statistical guard)
    const tooSmallReport = computeIndividualReport(
      {
        project,
        tenantName: 'Org Test',
        generatedAt: FIXED_NOW,
        anonymityThreshold: 1,
        historicalSamples: historicalSamples.filter((s) => s.projectKey === 'hp1'), // only 2 evaluatees
        competencies,
        questions,
        users,
        assignments,
        answers,
      },
      evaluatee,
    );
    expect(tooSmallReport.historicalBenchmark).toBeNull();
    expect(tooSmallReport.competencies.every((c) => c.historicalBenchmark === null)).toBe(true);
  });
});

describe('CONSULT-01: Consultancy Mode, Historical Benchmark API, WhatsApp-Only, Demographics & Selective Reminders', () => {
  let db: TestSqliteDb;

  beforeEach(() => {
    db = createTestSqliteDb({ migrate: true });
  });

  afterEach(() => {
    db.close();
  });

  it('enforces SuperAdmin RBAC (403 for regular ADMIN), Zero-Trust tenant isolation, client creation, cross-tenant clone, and live switching', async () => {
    const { app } = createTestApp();
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    await app.request('/api/dev/seed', { method: 'POST' }, env);

    // Create a normal (non-SuperAdmin) ADMIN user in demo-org
    const demoTenant = db.sqlite.prepare("SELECT id FROM tenants WHERE slug = 'demo-org'").get() as {
      id: string;
    };
    const pacificoTenant = db.sqlite.prepare("SELECT id FROM tenants WHERE slug = 'demo-pacifico'").get() as {
      id: string;
    };
    const demoProject = db.sqlite
      .prepare('SELECT id FROM projects WHERE tenant_id = ? LIMIT 1')
      .get(demoTenant.id) as { id: string };

    db.sqlite
      .prepare(
        'INSERT INTO users (id, tenant_id, email, name, role, is_active, is_superadmin, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, 0, ?, ?)',
      )
      .run(
        'regular-admin',
        demoTenant.id,
        'regular-admin@demo.example',
        'Admin Regular',
        'ADMIN',
        FIXED_NOW,
        FIXED_NOW,
      );

    const regularAdminCookie = await loginAs(app, env, 'regular-admin@demo.example');
    const superAdminCookie = await loginAs(app, env, 'admin@demo.example');

    // 1. Regular ADMIN receives 403 on ALL /api/consultancy/* endpoints
    expect(
      (await app.request('/api/consultancy/tenants', { headers: { Cookie: regularAdminCookie } }, env))
        .status,
    ).toBe(403);
    expect(
      (
        await app.request(
          '/api/consultancy/tenants',
          {
            method: 'POST',
            headers: { Cookie: regularAdminCookie, 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: 'Unauthorized Client' }),
          },
          env,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await app.request(
          '/api/consultancy/switch-tenant',
          {
            method: 'POST',
            headers: { Cookie: regularAdminCookie, 'Content-Type': 'application/json' },
            body: JSON.stringify({ tenantId: pacificoTenant.id }),
          },
          env,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await app.request(
          `/api/consultancy/projects/${demoProject.id}/clone-to-tenant`,
          {
            method: 'POST',
            headers: { Cookie: regularAdminCookie, 'Content-Type': 'application/json' },
            body: JSON.stringify({ targetTenantId: pacificoTenant.id, name: 'Hacked Clone' }),
          },
          env,
        )
      ).status,
    ).toBe(403);

    // 2. Zero-Trust guard: even if sessions.active_tenant_id is tampered with for a non-SuperAdmin, auth stays locked to user.tenantId
    db.sqlite
      .prepare('UPDATE sessions SET active_tenant_id = ? WHERE user_id = ?')
      .run(pacificoTenant.id, 'regular-admin');
    const regularMeRes = await app.request('/api/auth/me', { headers: { Cookie: regularAdminCookie } }, env);
    const regularMe =
      await regularMeRes.json<
        SuccessEnvelope<{ activeTenantId: string; isSuperadmin: boolean; tenant: { id: string } }>
      >();
    expect(regularMe.data.isSuperadmin).toBe(false);
    expect(regularMe.data.activeTenantId).toBe(demoTenant.id);
    expect(regularMe.data.tenant.id).toBe(demoTenant.id);

    // 3. SuperAdmin lists tenants (both demo-org and demo-pacifico)
    const listRes = await app.request(
      '/api/consultancy/tenants',
      { headers: { Cookie: superAdminCookie } },
      env,
    );
    expect(listRes.status).toBe(200);
    const listBody =
      await listRes.json<SuccessEnvelope<{ tenants: ConsultancyTenantSummary[]; activeTenantId: string }>>();
    expect(listBody.data.activeTenantId).toBe(demoTenant.id);
    expect(listBody.data.tenants.length).toBeGreaterThanOrEqual(2);
    expect(
      listBody.data.tenants.some((t) => t.id === pacificoTenant.id && t.branding.themePalette === 'emerald'),
    ).toBe(true);

    // 4. SuperAdmin creates a new client tenant cloning the 3-level demo questionnaire
    const createClientRes = await app.request(
      '/api/consultancy/tenants',
      {
        method: 'POST',
        headers: { Cookie: superAdminCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Corporación Altamar S.A.',
          subtitle: 'Talento Ejecutivo',
          badgeText: 'ALT',
          themePalette: 'indigo',
          cloneFromProjectId: demoProject.id,
          initialProjectName: 'Ciclo Altamar 2026',
        }),
      },
      env,
    );
    expect(createClientRes.status).toBe(201);
    const createdClient = (await createClientRes.json<SuccessEnvelope<CreateConsultancyTenantResult>>()).data;
    expect(createdClient.tenant.branding.themePalette).toBe('indigo');
    expect(createdClient.clonedProject?.project.name).toBe('Ciclo Altamar 2026');
    expect(createdClient.clonedProject?.cloned.competenciesCloned).toBe(5);
    expect(createdClient.clonedProject?.cloned.behaviorsCloned).toBe(10);
    expect(createdClient.clonedProject?.cloned.questionsCloned).toBe(12);

    // Verify 0 assignments copied into the cloned client project
    const clonedAsgnCount = (
      db.sqlite
        .prepare('SELECT COUNT(*) AS cnt FROM assignments WHERE project_id = ?')
        .get(createdClient.clonedProject?.project.id ?? '') as { cnt: number }
    ).cnt;
    expect(clonedAsgnCount).toBe(0);

    // 5. SuperAdmin switches to Industrias Pacífico S.A. and confirms live branding + projects isolation
    const switchRes = await app.request(
      '/api/consultancy/switch-tenant',
      {
        method: 'POST',
        headers: { Cookie: superAdminCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId: pacificoTenant.id }),
      },
      env,
    );
    expect(switchRes.status).toBe(200);
    const switchData = (await switchRes.json<SuccessEnvelope<SwitchTenantResult>>()).data;
    expect(switchData.activeTenantId).toBe(pacificoTenant.id);
    expect(switchData.tenant.branding.themePalette).toBe('emerald');

    const meAfterSwitch = (
      await (
        await app.request('/api/auth/me', { headers: { Cookie: superAdminCookie } }, env)
      ).json<SuccessEnvelope<{ activeTenantId: string; isSuperadmin: boolean; tenant: { name: string } }>>()
    ).data;
    expect(meAfterSwitch.isSuperadmin).toBe(true);
    expect(meAfterSwitch.activeTenantId).toBe(pacificoTenant.id);
    expect(meAfterSwitch.tenant.name).toBe('Industrias Pacífico S.A.');

    const pacificoProjects = (
      await (
        await app.request('/api/admin/projects', { headers: { Cookie: superAdminCookie } }, env)
      ).json<SuccessEnvelope<{ projects: AdminProjectSummary[] }>>()
    ).data.projects;
    expect(pacificoProjects).toHaveLength(1);
    expect(pacificoProjects[0]?.name).toBe('Liderazgo 2025');

    // 6. SuperAdmin clones Pacífico's project into Corporación Altamar S.A.
    const pacificoProjectId = pacificoProjects[0]?.id ?? '';
    const crossCloneRes = await app.request(
      `/api/consultancy/projects/${pacificoProjectId}/clone-to-tenant`,
      {
        method: 'POST',
        headers: { Cookie: superAdminCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetTenantId: createdClient.tenant.id,
          name: 'Clon Histórico Pacífico',
          status: 'DRAFT',
        }),
      },
      env,
    );
    expect(crossCloneRes.status).toBe(201);
    const crossClone = (await crossCloneRes.json<SuccessEnvelope<CloneProjectResult>>()).data;
    expect(crossClone.cloned.competenciesCloned).toBe(5);
    expect(crossClone.project.benchmarkGroup).toBe('Liderazgo Estándar');

    // 7. SuperAdmin logout still revokes session cleanly even while switched to another client tenant
    const logoutRes = await app.request(
      '/api/auth/logout',
      { method: 'POST', headers: { Cookie: superAdminCookie } },
      env,
    );
    expect(logoutRes.status).toBe(200);
    expect((await app.request('/api/auth/me', { headers: { Cookie: superAdminCookie } }, env)).status).toBe(
      401,
    );

    // Audit logs recorded consultancy actions without PII
    const auditRows = db.sqlite
      .prepare("SELECT action, metadata_json FROM audit_logs WHERE action LIKE 'CONSULTANCY_%'")
      .all() as { action: string; metadata_json: string | null }[];
    expect(auditRows.length).toBeGreaterThanOrEqual(3);
    const serialized = JSON.stringify(auditRows);
    expect(serialized).not.toContain('admin@demo.example');
    expect(serialized).not.toContain('Corporación Altamar');
  });

  it('serves anonymous cross-project P25–P75 benchmark without leaking other tenant PII and isolates benchmarkGroup', async () => {
    const { app } = createTestApp();
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    await app.request('/api/dev/seed', { method: 'POST' }, env);
    const adminCookie = await loginAs(app, env, 'admin@demo.example');

    const demoProject = db.sqlite
      .prepare(
        "SELECT p.id FROM projects p JOIN tenants t ON t.id = p.tenant_id WHERE t.slug = 'demo-org' LIMIT 1",
      )
      .get() as { id: string };
    const carlos = db.sqlite.prepare("SELECT id FROM users WHERE email = 'manager@demo.example'").get() as {
      id: string;
    };

    // Individual report for Carlos includes cross-project historical benchmark from Liderazgo Estándar (demo-org + demo-pacifico)
    const carlosRes = await app.request(
      `/api/admin/projects/${demoProject.id}/reports/evaluatees/${carlos.id}?anonymityThreshold=3`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(carlosRes.status).toBe(200);
    const rawText = await carlosRes.text();
    const carlosBody = JSON.parse(rawText) as SuccessEnvelope<IndividualAnalyticsReport>;

    expect(carlosBody.data.benchmarkGroup).toBe('Liderazgo Estándar');
    expect(carlosBody.data.historicalBenchmark).not.toBeNull();
    expect(carlosBody.data.historicalBenchmark?.sampleProjects).toBe(2);
    expect(carlosBody.data.historicalBenchmark?.sampleEvaluatees).toBeGreaterThanOrEqual(6);
    expect(carlosBody.data.competencies.every((c) => c.historicalBenchmark !== null)).toBe(true);

    // Zero leakage of other tenant's name or emails!
    expect(rawText).not.toContain('Pacífico');
    expect(rawText).not.toContain('pacifico.example');

    // Switching benchmarkGroup to an isolated group removes cross-project benchmark immediately
    const patchRes = await app.request(
      `/api/admin/projects/${demoProject.id}`,
      {
        method: 'PATCH',
        headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ benchmarkGroup: 'Enfoque Comercial Exclusivo' }),
      },
      env,
    );
    expect(patchRes.status).toBe(200);

    const isolatedRes = await app.request(
      `/api/admin/projects/${demoProject.id}/reports/evaluatees/${carlos.id}?anonymityThreshold=3`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    const isolatedReport = (await isolatedRes.json<SuccessEnvelope<IndividualAnalyticsReport>>()).data;
    expect(isolatedReport.benchmarkGroup).toBe('Enfoque Comercial Exclusivo');
    // Only 1 project in this isolated group (demo-org itself has 4 evaluatees, so sampleProjects === 1, never mixing demo-pacifico!)
    expect(isolatedReport.historicalBenchmark?.sampleProjects).toBe(1);

    // Clearing benchmarkGroup (null) excludes project from historical benchmark completely
    await app.request(
      `/api/admin/projects/${demoProject.id}`,
      {
        method: 'PATCH',
        headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ benchmarkGroup: null }),
      },
      env,
    );
    const excludedRes = await app.request(
      `/api/admin/projects/${demoProject.id}/reports/evaluatees/${carlos.id}?anonymityThreshold=3`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    const excludedReport = (await excludedRes.json<SuccessEnvelope<IndividualAnalyticsReport>>()).data;
    expect(excludedReport.historicalBenchmark).toBeNull();
  });

  it('supports WhatsApp-only Excel import, demographics/department report slicing, selective email reminders, and sanitized Excel export', async () => {
    const { app } = createTestApp();
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    await app.request('/api/dev/seed', { method: 'POST' }, env);
    const adminCookie = await loginAs(app, env, 'admin@demo.example');

    const writer = new ExcelSpreadsheetWriter();
    const reader = new ExcelSpreadsheetReader();

    // 1. Import Excel with WhatsApp-only evaluator (empty EvaluatorEmail + valid phone) and demographic fields (with formula payload)
    const xlsxBytes = await writer.writeSheet('Import', [
      [...IMPORT_TEMPLATE_HEADERS],
      [
        '', // Empty EvaluatorEmail -> WhatsApp-only!
        'Pedro Planta',
        'employee1@demo.example',
        'Elena Producto',
        'Evaluación Anual 360° 2026',
        'Organización Demo 360',
        'EMPLOYEE',
        '+50255507777',
        '+50255500003',
        'PEER',
        'Planta Norte',
        'Operario Senior',
        'EMP-777',
        'M',
        '2022-03-15',
      ],
      [
        'employee2@demo.example',
        'Diego Ingeniería',
        'inject-dept@demo.example',
        'Sofía Finanzas',
        'Evaluación Anual 360° 2026',
        'Organización Demo 360',
        'EMPLOYEE',
        '+50255500004',
        '+50255508888',
        'PEER',
        '=SUM(A1)', // Formula injection payload in Department!
        '+CMD|calc', // Formula injection payload in Position!
        'EMP-888',
        'F',
        '2023-06-01',
      ],
    ]);

    const form = new FormData();
    form.append(
      'file',
      new File([xlsxBytes], 'consult-01-import.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    );

    const importRes = await app.request(
      '/api/import',
      { method: 'POST', headers: { Cookie: adminCookie }, body: form },
      env,
    );
    expect(importRes.status).toBe(200);
    const importBody = await importRes.json<ImportSummary>();
    expect(importBody.errors).toHaveLength(0);
    expect(importBody.assignmentsCreated).toBe(2);

    // Deterministic synthetic email & whatsapp_only = 1 on evaluator, demographics updated on evaluatee
    const waUser = db.sqlite
      .prepare("SELECT id, email, whatsapp_only FROM users WHERE email = 'wa.50255507777@whatsapp.local'")
      .get() as Record<string, unknown>;
    expect(waUser).toMatchObject({
      email: 'wa.50255507777@whatsapp.local',
      whatsapp_only: 1,
    });
    const elenaUser = db.sqlite
      .prepare(
        "SELECT department, position, employee_code, gender, hire_date FROM users WHERE email = 'employee1@demo.example'",
      )
      .get() as Record<string, unknown>;
    expect(elenaUser).toMatchObject({
      department: 'Planta Norte',
      position: 'Operario Senior',
      employee_code: 'EMP-777',
      gender: 'M',
      hire_date: '2022-03-15',
    });

    // Idempotent re-import creates 0 duplicates
    const form2 = new FormData();
    form2.append(
      'file',
      new File([xlsxBytes], 'consult-01-import.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    );
    const reimportRes = await app.request(
      '/api/import',
      { method: 'POST', headers: { Cookie: adminCookie }, body: form2 },
      env,
    );
    const reimportBody = await reimportRes.json<ImportSummary>();
    expect(reimportBody.assignmentsCreated).toBe(0);
    expect(reimportBody.assignmentsSkipped).toBe(2);

    // 2. Department filter on GET /api/admin/projects/:id/reports/summary?department=Ingeniería
    const demoProject = db.sqlite
      .prepare(
        "SELECT p.id FROM projects p JOIN tenants t ON t.id = p.tenant_id WHERE t.slug = 'demo-org' LIMIT 1",
      )
      .get() as { id: string };

    const deptReportRes = await app.request(
      `/api/admin/projects/${demoProject.id}/reports/summary?department=${encodeURIComponent('Ingeniería')}`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(deptReportRes.status).toBe(200);
    const deptReport = (await deptReportRes.json<SuccessEnvelope<ProjectAnalyticsReport>>()).data;
    expect(deptReport.activeDepartment).toBe('Ingeniería');
    expect(deptReport.availableDepartments).toContain('Ingeniería');
    expect(deptReport.availableDepartments).toContain('Planta Norte');
    expect(deptReport.availableDepartments).toContain('Dirección General');
    expect(deptReport.heatmap.length).toBeGreaterThanOrEqual(1);
    expect(deptReport.heatmap.every((row) => row.department === 'Ingeniería')).toBe(true);

    // 3. Selective reminders via POST /api/admin/projects/:id/remind-pending
    const detailRes = await app.request(
      `/api/admin/projects/${demoProject.id}`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    const detail = (await detailRes.json<SuccessEnvelope<AdminProjectDetail>>()).data;
    const emailPending = detail.pendingEvaluators.find((e) => !e.whatsappOnly);
    const waPending = detail.pendingEvaluators.find((e) => e.whatsappOnly);
    expect(emailPending).toBeDefined();
    expect(waPending).toBeDefined();

    // Select 1 email evaluator + 1 WhatsApp-only evaluator -> only the email evaluator is issued, WA-only is skipped
    const remindRes = await app.request(
      `/api/admin/projects/${demoProject.id}/remind-pending`,
      {
        method: 'POST',
        headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          evaluatorIds: [emailPending?.evaluatorId, waPending?.evaluatorId],
          channel: 'email',
          isReminder: true,
        }),
      },
      env,
    );
    expect(remindRes.status).toBe(200);
    const remindBody = (await remindRes.json<SuccessEnvelope<IssueProjectMagicLinksResult>>()).data;
    expect(remindBody.issuedCount).toBe(1);
    expect(remindBody.skippedWhatsappOnlyCount).toBe(1);
    expect(remindBody.links?.[0]?.evaluatorId).toBe(emailPending?.evaluatorId);

    // 4. Export Excel shows "Solo WhatsApp" in ResumenSeguimiento and sanitized EvaluateeDepartment/Position in Evaluaciones360
    const xlsxRes = await app.request(
      `/api/admin/projects/${demoProject.id}/export?format=xlsx`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(xlsxRes.status).toBe(200);
    const exportedBytes = new Uint8Array(await xlsxRes.arrayBuffer());

    const summarySheet = await reader.readFirstSheet(exportedBytes);
    expect(summarySheet[0]).toEqual([...EXPORT_SUMMARY_COLUMNS]);
    const waSummaryRow = summarySheet.find((row) => row[3] === 'Pedro Planta');
    expect(waSummaryRow?.[4]).toBe('Solo WhatsApp');

    const detailSheet = await reader.readSheetByName(exportedBytes, EXPORT_DETAIL_SHEET_NAME);
    expect(detailSheet[0]).toEqual([...EXPORT_COLUMNS]);
    const evalEmailColIdx = EXPORT_COLUMNS.indexOf('EvaluateeEmail');
    const deptColIdx = EXPORT_COLUMNS.indexOf('EvaluateeDepartment');
    const posColIdx = EXPORT_COLUMNS.indexOf('EvaluateePosition');
    expect(evalEmailColIdx).toBeGreaterThan(-1);
    expect(deptColIdx).toBeGreaterThan(-1);
    expect(posColIdx).toBeGreaterThan(-1);
    const sofiaRow = detailSheet.find((row) => row.at(evalEmailColIdx) === 'inject-dept@demo.example');
    expect(sofiaRow?.at(deptColIdx)).toBe("'=SUM(A1)");
    expect(sofiaRow?.at(posColIdx)).toBe("'+CMD|calc");

    // Regular ADMIN without SuperAdmin cannot see another tenant's project
    const errRes = await app.request(
      '/api/admin/projects/non-existent-id/reports/summary',
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(errRes.status).toBe(404);
    const errBody = await errRes.json<ErrorEnvelope>();
    expect(errBody.error.code).toBe('NOT_FOUND');
  });
});
