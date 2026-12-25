import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type {
  AdminProjectDetail,
  AdminProjectSummary,
  IssueProjectMagicLinksResult,
} from '../src/domain/services/admin-project-service';
import { buildMagicLinkEmailTemplate } from '../src/domain/services/email-template';
import type { ImportSummary } from '../src/domain/services/import-service';
import { buildWhatsAppUrl } from '../src/domain/services/whatsapp-link';
import type { Bindings } from '../src/infra/config';
import { ExcelSpreadsheetWriter } from '../src/infra/excel/excel-adapter';
import { ResendMailer } from '../src/infra/mail/resend-mailer';
import { AUTH, IMPORT_EXCEL_HEADERS, IMPORT_TEMPLATE_HEADERS } from '../src/shared/constants';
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

describe('DIST-01: WhatsApp link generator & Resend HTML email template', () => {
  it('builds wa.me URL with digits-only phone when present and contact-picker URL when absent', () => {
    const withPhone = buildWhatsAppUrl({
      tenantName: 'Organización Demo 360',
      evaluatorName: 'Elena Producto',
      projectName: 'Evaluación Anual 360° 2026',
      pendingCount: 2,
      magicLinkUrl: 'https://demo.example/auth/verify?token=abc123',
      phone: '+502 5550-0003',
      isReminder: true,
    });
    expect(withPhone.startsWith('https://wa.me/50255500003?text=')).toBe(true);
    const decodedWithPhone = decodeURIComponent(withPhone.split('?text=')[1] ?? '');
    expect(decodedWithPhone).toContain('Organización Demo 360');
    expect(decodedWithPhone).toContain('2 evaluaciones pendientes');
    expect(decodedWithPhone).toContain('https://demo.example/auth/verify?token=abc123');

    const withoutPhone = buildWhatsAppUrl({
      tenantName: 'Organización Demo 360',
      evaluatorName: 'Sofía Operaciones',
      projectName: 'Evaluación Anual 360° 2026',
      pendingCount: 1,
      magicLinkUrl: 'https://demo.example/auth/verify?token=xyz789',
      phone: null,
      isReminder: false,
    });
    expect(withoutPhone.startsWith('https://wa.me/?text=')).toBe(true);
    const decodedWithoutPhone = decodeURIComponent(withoutPhone.split('?text=')[1] ?? '');
    expect(decodedWithoutPhone).toContain('1 evaluación pendiente');
  });

  it('renders corporate HTML and plain-text email and handles Resend 200 and 403 sandbox gracefully', async () => {
    const rendered = buildMagicLinkEmailTemplate({
      toEmail: 'elena@demo.example',
      toName: 'Elena <Producto>',
      tenantName: 'Organización Demo 360',
      magicLinkUrl: 'https://demo.example/auth/verify?token=tok123',
      expiresInMinutes: 72 * 60,
      projectName: 'Evaluación Anual 360° 2026',
      isReminder: true,
      pendingAssignments: 2,
    });

    expect(rendered.subject).toContain('Recordatorio');
    expect(rendered.html).toContain('#2563eb');
    expect(rendered.html).toContain('72 horas');
    expect(rendered.html).toContain('Elena &lt;Producto&gt;');
    expect(rendered.text).toContain('https://demo.example/auth/verify?token=tok123');
    expect(rendered.text).toContain('72 horas');

    // Mock Resend 200 OK
    const capturedRequests: { url: string; body: Record<string, unknown>; auth: string }[] = [];
    const okMailer = new ResendMailer({
      apiKey: 're_test_secret_key',
      from: 'Evaluación 360° <onboarding@resend.dev>',
      fetchFn: (input, init) => {
        const headers = new Headers(init?.headers);
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const bodyText = typeof init?.body === 'string' ? init.body : '{}';
        capturedRequests.push({
          url,
          body: JSON.parse(bodyText) as Record<string, unknown>,
          auth: headers.get('Authorization') ?? '',
        });
        return Promise.resolve(new Response(JSON.stringify({ id: 'email_123' }), { status: 200 }));
      },
    });

    const okResult = await okMailer.sendMagicLink({
      toEmail: 'elena@demo.example',
      toName: 'Elena Producto',
      tenantName: 'Organización Demo 360',
      magicLinkUrl: 'https://demo.example/auth/verify?token=tok123',
      expiresInMinutes: 4320,
      projectName: 'Evaluación Anual 360° 2026',
      isReminder: true,
      pendingAssignments: 2,
    });

    expect(okResult).toEqual({ mode: 'resend', status: 'sent', delivered: true });
    expect(capturedRequests).toHaveLength(1);
    expect(capturedRequests[0]?.url).toBe('https://api.resend.com/emails');
    expect(capturedRequests[0]?.auth).toBe('Bearer re_test_secret_key');
    expect(capturedRequests[0]?.body['from']).toBe('Evaluación 360° <onboarding@resend.dev>');

    // Mock Resend 403 sandbox domain error (must NOT throw or leak API key)
    const sandboxMailer = new ResendMailer({
      apiKey: 're_test_secret_key',
      from: 'Evaluación 360° <onboarding@resend.dev>',
      fetchFn: () =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              statusCode: 403,
              name: 'validation_error',
              message: 'You can only send testing emails to your own email address.',
            }),
            { status: 403 },
          ),
        ),
    });

    const failResult = await sandboxMailer.sendMagicLink({
      toEmail: 'other@demo.example',
      toName: 'Otro Usuario',
      tenantName: 'Organización Demo 360',
      magicLinkUrl: 'https://demo.example/auth/verify?token=tok456',
      expiresInMinutes: 4320,
    });

    expect(failResult.status).toBe('failed');
    expect(failResult.delivered).toBe(false);
    expect(failResult.errorReason).toContain('sandbox (403)');
    expect(failResult.errorReason).not.toContain('re_test_secret_key');
  });
});

describe('DIST-01: Phone migration, 7/9-column Excel import, 72h TTL & Multi-Channel Distribution API', () => {
  let db: TestSqliteDb;
  const writer = new ExcelSpreadsheetWriter();

  beforeEach(() => {
    db = createTestSqliteDb({ migrate: true });
  });

  afterEach(() => {
    db.close();
  });

  it('persists optional user phone numbers, keeps 7-col import compatible, and validates 9-col phones', async () => {
    const { app } = createTestApp();
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    await app.request('/api/dev/seed', { method: 'POST' }, env);
    const adminCookie = await loginAs(app, env, 'admin@demo.example');

    // Verify seeded demo users include phones and at least one null phone
    const projectsRes = await app.request('/api/admin/projects', { headers: { Cookie: adminCookie } }, env);
    const projectsBody = await projectsRes.json<SuccessEnvelope<{ projects: AdminProjectSummary[] }>>();
    const demoProjectId = projectsBody.data.projects[0]?.id ?? '';

    const detailRes = await app.request(
      `/api/admin/projects/${demoProjectId}`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    const detailBody = await detailRes.json<SuccessEnvelope<AdminProjectDetail>>();
    const pendingList = detailBody.data.pendingEvaluators;
    expect(pendingList.length).toBeGreaterThanOrEqual(4);
    expect(pendingList.some((p) => p.evaluatorPhone === '+50255500003')).toBe(true);
    expect(pendingList.some((p) => p.evaluatorPhone === null)).toBe(true);

    // 7-column .xlsx (legacy, no phones) still passes with HTTP 200
    const sevenColBytes = await writer.writeSheet('Legacy7', [
      [...IMPORT_EXCEL_HEADERS],
      [
        'legacy1@demo.example',
        'Legacy Uno',
        'legacy2@demo.example',
        'Legacy Dos',
        'Proyecto Compat 7Col',
        'Organización Demo 360',
        'EMPLOYEE',
      ],
    ]);
    const sevenColRes = await app.request(
      '/api/import',
      {
        method: 'POST',
        headers: { Cookie: adminCookie },
        body: makeMultipartFile(sevenColBytes, 'legacy-7.xlsx'),
      },
      env,
    );
    expect(sevenColRes.status).toBe(200);
    const sevenColBody = await sevenColRes.json<ImportSummary>();
    expect(sevenColBody.assignmentsCreated).toBe(1);

    // 9-column .xlsx with 1 valid row (formatted phone) and 1 invalid phone row -> 207 Multi-Status
    const nineColBytes = await writer.writeSheet('Phones9', [
      [...IMPORT_TEMPLATE_HEADERS],
      [
        'wa.valid1@demo.example',
        'WA Uno',
        'wa.valid2@demo.example',
        'WA Dos',
        'Proyecto WhatsApp 9Col',
        'Organización Demo 360',
        'EMPLOYEE',
        '+502 5511-2233',
        '(502) 5544-5566',
      ],
      [
        'wa.bad1@demo.example',
        'WA Bad',
        'wa.valid2@demo.example',
        'WA Dos',
        'Proyecto WhatsApp 9Col',
        'Organización Demo 360',
        'EMPLOYEE',
        'abc-123',
        '',
      ],
    ]);
    const nineColRes = await app.request(
      '/api/import',
      {
        method: 'POST',
        headers: { Cookie: adminCookie },
        body: makeMultipartFile(nineColBytes, 'phones-9.xlsx'),
      },
      env,
    );
    expect(nineColRes.status).toBe(207);
    const nineColBody = await nineColRes.json<ImportSummary>();
    expect(nineColBody.assignmentsCreated).toBe(1);
    expect(nineColBody.errors).toHaveLength(1);
    expect(nineColBody.errors[0]).toMatchObject({
      row: 3,
      field: 'EvaluatorPhone',
      code: 'INVALID_PHONE',
    });

    // Confirm normalized phone stored in DB
    const storedUser = db.sqlite
      .prepare('SELECT phone FROM users WHERE email = ?')
      .get('wa.valid1@demo.example') as { phone: string | null } | undefined;
    expect(storedUser?.phone).toBe('+50255112233');
  });

  it('enforces differentiated TTL (15m self-login vs 72h Admin), single-use, channels, RBAC, Multi-Tenant & zero-PII audit', async () => {
    const { app } = createTestApp();
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    await app.request('/api/dev/seed', { method: 'POST' }, env);

    // Self-login magic link uses 15-minute TTL
    const selfReq = await app.request(
      '/api/auth/magic-link',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@demo.example' }),
      },
      env,
    );
    expect(selfReq.status).toBe(200);
    const selfTokenRow = db.sqlite
      .prepare('SELECT expires_at, created_at FROM magic_link_tokens ORDER BY created_at DESC LIMIT 1')
      .get() as { expires_at: number; created_at: number };
    expect(selfTokenRow.expires_at - selfTokenRow.created_at).toBe(AUTH.magicLinkTtlMs);

    const adminCookie = await loginAs(app, env, 'admin@demo.example');
    const managerCookie = await loginAs(app, env, 'manager@demo.example');
    const employeeCookie = await loginAs(app, env, 'employee1@demo.example');

    const projectsRes = await app.request('/api/admin/projects', { headers: { Cookie: adminCookie } }, env);
    const projectsBody = await projectsRes.json<SuccessEnvelope<{ projects: AdminProjectSummary[] }>>();
    const projectId = projectsBody.data.projects[0]?.id ?? '';

    const detailRes = await app.request(
      `/api/admin/projects/${projectId}`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    const detailBody = await detailRes.json<SuccessEnvelope<AdminProjectDetail>>();
    const targetWithPhone = detailBody.data.pendingEvaluators.find((e) => e.evaluatorPhone !== null);
    expect(targetWithPhone).toBeDefined();
    if (!targetWithPhone) return;

    // Issue WhatsApp reminder for single evaluator -> 72h TTL + wa.me URL + magicLinkUrl
    const waRes = await app.request(
      `/api/admin/projects/${projectId}/magic-links`,
      {
        method: 'POST',
        headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          evaluatorId: targetWithPhone.evaluatorId,
          channel: 'whatsapp',
          isReminder: true,
        }),
      },
      env,
    );
    expect(waRes.status).toBe(200);
    const waBody = await waRes.json<SuccessEnvelope<IssueProjectMagicLinksResult>>();
    expect(waBody.data.channel).toBe('whatsapp');
    expect(waBody.data.isReminder).toBe(true);
    expect(waBody.data.issuedCount).toBe(1);
    const waItem = waBody.data.links?.[0];
    expect(waItem?.whatsappUrl).toMatch(/^https:\/\/wa\.me\/5025550000\d\?text=/);
    expect(waItem?.magicLinkUrl).toContain('/auth/verify?token=');

    // Verify 72h TTL in DB for the newly issued Admin token (unused)
    const adminTokenRow = db.sqlite
      .prepare(
        'SELECT expires_at, created_at FROM magic_link_tokens WHERE user_id = ? AND used_at IS NULL LIMIT 1',
      )
      .get(targetWithPhone.evaluatorId) as { expires_at: number; created_at: number };
    expect(adminTokenRow.expires_at - adminTokenRow.created_at).toBe(AUTH.adminMagicLinkTtlMs);

    // Verify strict single-use on the 72h token
    const rawWaToken = new URL(waItem?.magicLinkUrl ?? '').searchParams.get('token') ?? '';
    const firstUse = await app.request(
      '/api/auth/verify',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: rawWaToken }),
      },
      env,
    );
    expect(firstUse.status).toBe(200);

    const secondUse = await app.request(
      '/api/auth/verify',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: rawWaToken }),
      },
      env,
    );
    expect(secondUse.status).toBe(401);

    // RBAC: MANAGER and EMPLOYEE get 403
    const managerRes = await app.request(
      `/api/admin/projects/${projectId}/magic-links`,
      {
        method: 'POST',
        headers: { Cookie: managerCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: 'whatsapp' }),
      },
      env,
    );
    expect(managerRes.status).toBe(403);

    const empRes = await app.request(
      `/api/admin/projects/${projectId}/magic-links`,
      {
        method: 'POST',
        headers: { Cookie: employeeCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: 'email' }),
      },
      env,
    );
    expect(empRes.status).toBe(403);

    // Multi-Tenant: Tenant B ADMIN gets 404
    db.sqlite
      .prepare(
        `INSERT INTO tenants (id, name, slug, branding_json, created_at, updated_at)
         VALUES (?, ?, ?, NULL, ?, ?)`,
      )
      .run('tenant-b-dist', 'Organización B', 'tenant-b-dist', FIXED_NOW, FIXED_NOW);
    db.sqlite
      .prepare(
        `INSERT INTO users (id, tenant_id, email, name, phone, role, password_hash, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, NULL, ?, NULL, 1, ?, ?)`,
      )
      .run(
        'user-b-dist',
        'tenant-b-dist',
        'admin@tenant-b-dist.example',
        'Admin B',
        'ADMIN',
        FIXED_NOW,
        FIXED_NOW,
      );
    const tenantBCookie = await loginAs(app, env, 'admin@tenant-b-dist.example');

    const crossTenantRes = await app.request(
      `/api/admin/projects/${projectId}/magic-links`,
      {
        method: 'POST',
        headers: { Cookie: tenantBCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: 'both', isReminder: true }),
      },
      env,
    );
    expect(crossTenantRes.status).toBe(404);

    // Audit log contains ADMIN_REMINDERS_SENT with zero PII (no emails, phones, or raw tokens)
    const auditRows = db.sqlite
      .prepare("SELECT action, metadata_json FROM audit_logs WHERE action = 'ADMIN_REMINDERS_SENT'")
      .all() as { action: string; metadata_json: string | null }[];
    expect(auditRows.length).toBeGreaterThanOrEqual(1);
    const serialized = JSON.stringify(auditRows);
    expect(serialized).not.toContain(targetWithPhone.evaluatorEmail);
    expect(serialized).not.toContain(targetWithPhone.evaluatorPhone ?? '+502');
    expect(serialized).not.toContain(rawWaToken);
  });
});
