import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  EXPORT_COLUMNS,
  EXPORT_DETAIL_SHEET_NAME,
  EXPORT_SUMMARY_COLUMNS,
  EXPORT_SUMMARY_SHEET_NAME,
  type ExportJsonResult,
} from '../src/domain/services/export-service';
import type { ImportSummary } from '../src/domain/services/import-service';
import { sanitizeSpreadsheetCell } from '../src/domain/utils/spreadsheet-security';
import type { Bindings } from '../src/infra/config';
import { ExcelSpreadsheetReader, ExcelSpreadsheetWriter } from '../src/infra/excel/excel-adapter';
import { AUTH, IMPORT_EXCEL_HEADERS, IMPORT_TEMPLATE_HEADERS, LIMITS } from '../src/shared/constants';
import type { ErrorEnvelope, SuccessEnvelope } from '../src/shared/envelope';
import { createTestApp, FIXED_NOW, testEnv } from './helpers';
import { createTestSqliteDb, type TestSqliteDb } from './sqlite-d1';

/** Minimal ZIP reader (central directory + raw deflate via Web Streams) to inspect worksheet XML. */
async function readZipEntries(bytes: Uint8Array): Promise<Map<string, string>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder('utf-8');
  let eocd = bytes.byteLength - 22;
  while (eocd >= 0 && view.getUint32(eocd, true) !== 0x06054b50) eocd -= 1;
  const total = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  const out = new Map<string, string>();
  for (let i = 0; i < total; i += 1) {
    const method = view.getUint16(offset + 10, true);
    const compSize = view.getUint32(offset + 20, true);
    const nameLen = view.getUint16(offset + 28, true);
    const extraLen = view.getUint16(offset + 30, true);
    const commentLen = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLen));
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + localNameLen + localExtraLen;
    const raw = bytes.subarray(start, start + compSize);
    if (method === 0) {
      out.set(name, decoder.decode(raw));
    } else {
      const ds = new DecompressionStream('deflate-raw');
      const stream = new Blob([raw]).stream().pipeThrough(ds);
      const xml = await new Response(stream).text();
      out.set(name, xml);
    }
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const STATIC_TEMPLATE_PATH = join(ROOT, 'public', 'templates', 'core-eval-360-template.xlsx');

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

function makeMultipartRequest(bytes: Uint8Array, filename: string, mimeType: string): FormData {
  const form = new FormData();
  const copy = new Uint8Array(bytes);
  form.append('file', new File([copy.buffer], filename, { type: mimeType }));
  return form;
}

describe('OWASP Formula Injection sanitizer (sanitizeSpreadsheetCell)', () => {
  it('neutralizes dangerous leading characters and leading whitespace + formula triggers', () => {
    expect(sanitizeSpreadsheetCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(sanitizeSpreadsheetCell('+1+1')).toBe("'+1+1");
    expect(sanitizeSpreadsheetCell('-2+3')).toBe("'-2+3");
    expect(sanitizeSpreadsheetCell('@SUM(A1:A5)')).toBe("'@SUM(A1:A5)");
    expect(sanitizeSpreadsheetCell('  =HYPERLINK("http://evil.test")')).toBe(
      '\'  =HYPERLINK("http://evil.test")',
    );
    expect(sanitizeSpreadsheetCell('\t=1+1')).toBe("'\t=1+1");
    expect(sanitizeSpreadsheetCell('\r+1')).toBe("'\r+1");
  });

  it('leaves normal text untouched', () => {
    expect(sanitizeSpreadsheetCell('Organización Demo 360')).toBe('Organización Demo 360');
    expect(sanitizeSpreadsheetCell('Excelente desempeño técnico.')).toBe('Excelente desempeño técnico.');
    expect(sanitizeSpreadsheetCell('')).toBe('');
  });
});

describe('BACK-01 & BACK-02: Bulk Excel Import, Template & Secure Export', () => {
  let db: TestSqliteDb;
  const writer = new ExcelSpreadsheetWriter();
  const reader = new ExcelSpreadsheetReader();

  beforeEach(() => {
    db = createTestSqliteDb({ migrate: true });
  });

  afterEach(() => {
    db.close();
  });

  it('imports .xlsx via multipart and JSON idempotently, and verifies static + API templates', async () => {
    const { app } = createTestApp();
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    await app.request('/api/dev/seed', { method: 'POST' }, env);
    const adminCookie = await loginAs(app, env, 'admin@demo.example');
    const empCookie = await loginAs(app, env, 'employee1@demo.example');

    // RBAC: EMPLOYEE cannot access /api/import or /api/import/template
    expect((await app.request('/api/import/template', { headers: { Cookie: empCookie } }, env)).status).toBe(
      403,
    );

    // Download template from API and verify headers match static template
    const tplRes = await app.request('/api/import/template', { headers: { Cookie: adminCookie } }, env);
    expect(tplRes.status).toBe(200);
    expect(tplRes.headers.get('content-disposition')).toContain('core-eval-360-template.xlsx');
    const tplBytes = new Uint8Array(await tplRes.arrayBuffer());
    const tplRows = await reader.readFirstSheet(tplBytes);
    expect(tplRows[0]).toEqual([...IMPORT_TEMPLATE_HEADERS]);
    expect(tplRows.length).toBe(5);

    // Static template on disk is also valid and matches headers
    const staticBytes = new Uint8Array(readFileSync(STATIC_TEMPLATE_PATH));
    const staticRows = await reader.readFirstSheet(staticBytes);
    expect(staticRows[0]).toEqual([...IMPORT_TEMPLATE_HEADERS]);

    // 1. Multipart .xlsx import with new users + new project
    const xlsxBytes = await writer.writeSheet('Import', [
      [...IMPORT_EXCEL_HEADERS],
      [
        'new1@demo.example',
        'Laura Finanzas',
        'new2@demo.example',
        'Mateo Ventas',
        'Evaluación Q3 2026',
        'Organización Demo 360',
        'MANAGER',
      ],
      [
        'new2@demo.example',
        'Mateo Ventas',
        'new1@demo.example',
        'Laura Finanzas',
        'Evaluación Q3 2026',
        'Organización Demo 360',
        '',
      ],
    ]);

    const res1 = await app.request(
      '/api/import',
      {
        method: 'POST',
        headers: { Cookie: adminCookie },
        body: makeMultipartRequest(
          xlsxBytes,
          'lote.xlsx',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ),
      },
      env,
    );
    expect(res1.status).toBe(200);
    const body1 = await res1.json<ImportSummary>();
    expect(body1).toEqual({
      success: true,
      totalRowsProcessed: 2,
      assignmentsCreated: 2,
      assignmentsSkipped: 0,
      usersCreated: 2,
      projectsCreated: 1,
      errors: [],
    });

    // 2. Second identical upload is strictly idempotent
    const res2 = await app.request(
      '/api/import',
      {
        method: 'POST',
        headers: { Cookie: adminCookie },
        body: makeMultipartRequest(
          xlsxBytes,
          'lote.xlsx',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ),
      },
      env,
    );
    expect(res2.status).toBe(200);
    const body2 = await res2.json<ImportSummary>();
    expect(body2).toEqual({
      success: true,
      totalRowsProcessed: 2,
      assignmentsCreated: 0,
      assignmentsSkipped: 2,
      usersCreated: 0,
      projectsCreated: 0,
      errors: [],
    });

    // 3. JSON batch import (for client-side chunking)
    const jsonRes = await app.request(
      '/api/import',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          rows: [
            {
              EvaluatorEmail: 'new3@demo.example',
              EvaluatorName: 'Paula Talento',
              EvaluateeEmail: 'new1@demo.example',
              EvaluateeName: 'Laura Finanzas',
              ProjectName: 'Evaluación Q3 2026',
              TenantName: 'Organización Demo 360',
              Role: 'EMPLOYEE',
            },
          ],
        }),
      },
      env,
    );
    expect(jsonRes.status).toBe(200);
    const jsonBody = await jsonRes.json<ImportSummary>();
    expect(jsonBody).toMatchObject({
      success: true,
      totalRowsProcessed: 1,
      assignmentsCreated: 1,
      assignmentsSkipped: 0,
      usersCreated: 1,
      projectsCreated: 0,
    });

    // Audit log recorded BULK_IMPORT_EXECUTED without emails/PII
    const audits = db.sqlite
      .prepare("SELECT action, metadata_json FROM audit_logs WHERE action = 'BULK_IMPORT_EXECUTED'")
      .all() as { action: string; metadata_json: string | null }[];
    expect(audits).toHaveLength(3);
    expect(JSON.stringify(audits)).not.toContain('new1@demo.example');
    expect(JSON.stringify(audits)).not.toContain('Laura Finanzas');
  });

  it('returns 207 Multi-Status for partial/granular row errors without aborting valid rows', async () => {
    const { app } = createTestApp();
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    await app.request('/api/dev/seed', { method: 'POST' }, env);
    const adminCookie = await loginAs(app, env, 'admin@demo.example');

    const mixedXlsx = await writer.writeSheet('Mixed', [
      [...IMPORT_EXCEL_HEADERS, 'RelationType'],
      // Valid row (row 2)
      [
        'ok1@demo.example',
        'Valido Uno',
        'ok2@demo.example',
        'Valido Dos',
        'Proyecto Mixto',
        'Organización Demo 360',
        'EMPLOYEE',
        'PEER',
      ],
      // Non-SELF relation with identical emails -> SELF_ASSIGNMENT_FORBIDDEN (row 3)
      [
        'ok1@demo.example',
        'Valido Uno',
        'ok1@demo.example',
        'Valido Uno',
        'Proyecto Mixto',
        'Organización Demo 360',
        'EMPLOYEE',
        'PEER',
      ],
      // Invalid email (row 4)
      [
        'not-an-email',
        'Malo',
        'ok2@demo.example',
        'Valido Dos',
        'Proyecto Mixto',
        'Organización Demo 360',
        'EMPLOYEE',
        '',
      ],
      // Invalid role (row 5)
      [
        'ok1@demo.example',
        'Valido Uno',
        'ok3@demo.example',
        'Valido Tres',
        'Proyecto Mixto',
        'Organización Demo 360',
        'SUPERADMIN',
        '',
      ],
      // Cross-tenant forbidden (row 6)
      [
        'ok1@demo.example',
        'Valido Uno',
        'ok2@demo.example',
        'Valido Dos',
        'Proyecto Mixto',
        'Otra Empresa Ajena',
        'EMPLOYEE',
        '',
      ],
    ]);

    const res = await app.request(
      '/api/import',
      {
        method: 'POST',
        headers: { Cookie: adminCookie },
        body: makeMultipartRequest(
          mixedXlsx,
          'mixed.xlsx',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ),
      },
      env,
    );

    expect(res.status).toBe(207);
    const body = await res.json<ImportSummary>();
    expect(body.success).toBe(false);
    expect(body.totalRowsProcessed).toBe(5);
    expect(body.assignmentsCreated).toBe(1);
    expect(body.projectsCreated).toBe(1);

    const errorCodes = body.errors.map((e) => e.code);
    expect(errorCodes).toContain('SELF_ASSIGNMENT_FORBIDDEN');
    expect(errorCodes).toContain('INVALID_EMAIL');
    expect(errorCodes).toContain('INVALID_ROLE');
    expect(errorCodes).toContain('CROSS_TENANT_FORBIDDEN');
  });

  it('returns 400 for missing file, bad headers, corrupt file and 413 for >10MB upload', async () => {
    const { app } = createTestApp();
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    await app.request('/api/dev/seed', { method: 'POST' }, env);
    const adminCookie = await loginAs(app, env, 'admin@demo.example');

    // Missing file field
    const emptyForm = new FormData();
    const noFileRes = await app.request(
      '/api/import',
      { method: 'POST', headers: { Cookie: adminCookie }, body: emptyForm },
      env,
    );
    expect(noFileRes.status).toBe(400);

    // Bad headers
    const badHeadersBytes = await writer.writeSheet('Bad', [
      ['WrongCol1', 'WrongCol2'],
      ['a', 'b'],
    ]);
    const badHeadersRes = await app.request(
      '/api/import',
      {
        method: 'POST',
        headers: { Cookie: adminCookie },
        body: makeMultipartRequest(
          badHeadersBytes,
          'bad.xlsx',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ),
      },
      env,
    );
    expect(badHeadersRes.status).toBe(400);
    const badHeadersBody = await badHeadersRes.json<ErrorEnvelope>();
    expect(badHeadersBody.error.code).toBe('VALIDATION_ERROR');

    // Corrupt file
    const corruptBytes = new TextEncoder().encode('not-a-valid-zip-xlsx-binary');
    const corruptRes = await app.request(
      '/api/import',
      {
        method: 'POST',
        headers: { Cookie: adminCookie },
        body: makeMultipartRequest(
          corruptBytes,
          'corrupt.xlsx',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ),
      },
      env,
    );
    expect(corruptRes.status).toBe(400);

    // Oversized (> 10 MB) -> 413 PAYLOAD_TOO_LARGE via Content-Length check
    const oversizedRes = await app.request(
      '/api/import',
      {
        method: 'POST',
        headers: {
          Cookie: adminCookie,
          'Content-Type': 'application/json',
          'Content-Length': String(LIMITS.excelUploadBytes + 1),
        },
        body: '{}',
      },
      env,
    );
    expect(oversizedRes.status).toBe(413);
  });

  it('exports sanitized JSON and .xlsx (neutralizing Formula Injection), enforces RBAC and Multi-Tenant isolation', async () => {
    const { app } = createTestApp();
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    await app.request('/api/dev/seed', { method: 'POST' }, env);
    const adminCookie = await loginAs(app, env, 'admin@demo.example');
    const emp1Cookie = await loginAs(app, env, 'employee1@demo.example');

    // Inject malicious formula-like strings in a user's name and an open answer
    db.sqlite
      .prepare("UPDATE users SET name = '=CMD|\" /C calc\"!A0' WHERE email = 'employee2@demo.example'")
      .run();

    const projectRow = db.sqlite.prepare('SELECT id, tenant_id FROM projects LIMIT 1').get() as {
      id: string;
      tenant_id: string;
    };
    const asgnRow = db.sqlite
      .prepare("SELECT id FROM assignments WHERE project_id = ? AND status = 'PENDING' LIMIT 1")
      .get(projectRow.id) as { id: string };
    const openQ = db.sqlite
      .prepare("SELECT id FROM questions WHERE tenant_id = ? AND type = 'OPEN' LIMIT 1")
      .get(projectRow.tenant_id) as {
      id: string;
    };

    db.sqlite
      .prepare(
        'INSERT INTO answers (id, tenant_id, assignment_id, question_id, text_value, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run('ans-formula', projectRow.tenant_id, asgnRow.id, openQ.id, '+1+1 @SUM(A1)', FIXED_NOW, FIXED_NOW);

    // RBAC: EMPLOYEE blocked (403)
    const empExportRes = await app.request(
      `/api/admin/projects/${projectRow.id}/export`,
      { headers: { Cookie: emp1Cookie } },
      env,
    );
    expect(empExportRes.status).toBe(403);

    // Multi-Tenant: Tenant B Admin gets 404 on Tenant A project
    db.sqlite
      .prepare('INSERT INTO tenants (id, name, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run('tenant-b', 'Org B', 'org-b', FIXED_NOW, FIXED_NOW);
    db.sqlite
      .prepare(
        'INSERT INTO users (id, tenant_id, email, name, role, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)',
      )
      .run('admin-b', 'tenant-b', 'admin@orgb.example', 'Admin B', 'ADMIN', FIXED_NOW, FIXED_NOW);
    const tenantBCookie = await loginAs(app, env, 'admin@orgb.example');

    const crossTenantRes = await app.request(
      `/api/admin/projects/${projectRow.id}/export`,
      { headers: { Cookie: tenantBCookie } },
      env,
    );
    expect(crossTenantRes.status).toBe(404);

    // JSON export: formula payloads are neutralized with leading '
    const jsonRes = await app.request(
      `/api/admin/projects/${projectRow.id}/export?format=json`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(jsonRes.status).toBe(200);
    const jsonBody = await jsonRes.json<SuccessEnvelope<ExportJsonResult>>();
    expect(jsonBody.data.rows.length).toBe(180); // 15 assignments * 12 questions

    const injectedNameRow = jsonBody.data.rows.find((r) => r.EvaluatorEmail === 'employee2@demo.example');
    expect(injectedNameRow?.EvaluatorName).toBe('\'=CMD|" /C calc"!A0');

    const injectedAnswerRow = jsonBody.data.rows.find(
      (r) => r.AssignmentId === asgnRow.id && r.QuestionType === 'OPEN' && r.TextValue === "'+1+1 @SUM(A1)",
    );
    expect(injectedAnswerRow?.TextValue).toBe("'+1+1 @SUM(A1)");

    // XLSX export: binary is readable by ExcelSpreadsheetReader and cells stay neutralized
    const xlsxRes = await app.request(
      `/api/admin/projects/${projectRow.id}/export?format=xlsx`,
      { headers: { Cookie: adminCookie } },
      env,
    );
    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.headers.get('content-type')).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(xlsxRes.headers.get('content-disposition')).toContain('attachment; filename=');

    const exportedBytes = new Uint8Array(await xlsxRes.arrayBuffer());
    const sheetNames = await reader.readSheetNames(exportedBytes);
    expect(sheetNames).toEqual([EXPORT_SUMMARY_SHEET_NAME, EXPORT_DETAIL_SHEET_NAME]);

    // First sheet: ResumenSeguimiento (1 row per assignment, PENDING before COMPLETED, sanitized)
    const summarySheet = await reader.readFirstSheet(exportedBytes);
    expect(summarySheet[0]).toEqual([...EXPORT_SUMMARY_COLUMNS]);
    expect(summarySheet.length).toBe(16); // 1 header + 15 assignments
    const summaryData = summarySheet.slice(1);
    const statuses = summaryData.map((row) => row[1]);
    const firstCompletedIndex = statuses.indexOf('Completada');
    expect(firstCompletedIndex).toBeGreaterThan(0);
    expect(statuses.slice(0, firstCompletedIndex).every((s) => s === 'Pendiente')).toBe(true);
    expect(statuses.slice(firstCompletedIndex).every((s) => s === 'Completada')).toBe(true);
    const summaryFlatStrings = summaryData.flat().filter((v): v is string => typeof v === 'string');
    expect(summaryFlatStrings).toContain('\'=CMD|" /C calc"!A0');
    // Phone numbers starting with '+' are neutralized against Formula Injection
    expect(summaryFlatStrings.some((v) => v.startsWith("'+502"))).toBe(true);
    // Completed rows have AnsweredCount === TotalQuestions (12); pending rows have 0/12
    const completedSummary = summaryData.find((row) => row[1] === 'Completada');
    expect(completedSummary?.[9]).toBe(12);
    expect(completedSummary?.[10]).toBe(12);
    const pendingSummary = summaryData.find((row) => row[1] === 'Pendiente' && row[9] === 0);
    expect(pendingSummary?.[9]).toBe(0);
    expect(pendingSummary?.[10]).toBe(12);
    // HOTFIX-02: Spanish labels, UTC timestamp format and no raw enum values in the summary sheet
    expect(pendingSummary?.[8]).toBeNull();
    expect(String(completedSummary?.[8])).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC$/);
    const relationships = new Set(summaryData.map((row) => row[2]));
    for (const rel of relationships) {
      expect(['Autoevaluación', 'Jefe', 'Par', 'Colaborador', 'Otro']).toContain(rel);
    }
    expect(relationships.has('Autoevaluación')).toBe(true);

    // Column widths are written on both sheets
    const sheetXml = await readZipEntries(exportedBytes);
    for (const [entry, count] of [
      ['xl/worksheets/sheet1.xml', EXPORT_SUMMARY_COLUMNS.length],
      ['xl/worksheets/sheet2.xml', EXPORT_COLUMNS.length],
    ] as const) {
      const xml = sheetXml.get(entry) ?? '';
      expect(xml).toContain('<cols>');
      expect((xml.match(/<col /g) ?? []).length).toBe(count);
    }

    // Second sheet: Evaluaciones360 (detailed raw data, fully intact & sanitized)
    const parsedExport = await reader.readSheetByName(exportedBytes, EXPORT_DETAIL_SHEET_NAME);
    expect(parsedExport.length).toBe(181); // 1 header + 180 rows
    expect(parsedExport[0]).toEqual(jsonBody.data.columns);

    const flatStrings = parsedExport.flat().filter((v): v is string => typeof v === 'string');
    expect(flatStrings).toContain('\'=CMD|" /C calc"!A0');
    expect(flatStrings).toContain("'+1+1 @SUM(A1)");

    // Audit log recorded PROJECT_EXPORT_EXECUTED without PII
    const exportAudits = db.sqlite
      .prepare("SELECT action, metadata_json FROM audit_logs WHERE action = 'PROJECT_EXPORT_EXECUTED'")
      .all() as { action: string; metadata_json: string | null }[];
    expect(exportAudits).toHaveLength(2);
    expect(JSON.stringify(exportAudits)).not.toContain('employee2@demo.example');
  });
});
