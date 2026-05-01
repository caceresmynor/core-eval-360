/**
 * importExcel.ts
 * Core business logic for parsing an uploaded Excel file and upserting
 * Keystone records (Users, Project, Assignments).
 *
 * Expected Excel columns (row 1 = headers):
 *   EvaluatorEmail | EvaluatorName | EvaluateeName | EvaluateeEmail | ProjectName | TenantName | Role
 */

import * as XLSX from 'xlsx';
import type { KeystoneContext } from '@keystone-6/core/types';

/** Shape of a parsed Excel row (all strings, validated at runtime). */
export interface ImportRow {
  EvaluatorEmail: string;
  EvaluatorName: string;
  EvaluateeEmail: string;
  EvaluateeName: string;
  ProjectName: string;
  TenantName: string;
  /** Optional – defaults to 'EMPLOYEE' if absent */
  Role?: string;
}

const REQUIRED_COLUMNS: Array<keyof ImportRow> = [
  'EvaluatorEmail',
  'EvaluatorName',
  'EvaluateeEmail',
  'EvaluateeName',
  'ProjectName',
  'TenantName',
];

const VALID_ROLES = ['ADMIN', 'MANAGER', 'EMPLOYEE'] as const;

/**
 * Parse raw file buffer into an array of ImportRow objects.
 * Throws a descriptive error if required columns are missing.
 */
export function parseExcelBuffer(buffer: Buffer): ImportRow[] {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];

  if (!sheetName) {
    throw new Error('El archivo Excel no contiene hojas de trabajo.');
  }

  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<ImportRow>(sheet, { defval: '' });

  if (rows.length === 0) {
    throw new Error('La hoja de trabajo está vacía. No hay filas para importar.');
  }

  // Validate that required columns exist in the first row
  const firstRow = rows[0];
  const missingColumns = REQUIRED_COLUMNS.filter(col => !(col in firstRow));
  if (missingColumns.length > 0) {
    throw new Error(`Columnas faltantes en el Excel: ${missingColumns.join(', ')}`);
  }

  return rows;
}

/** Result summary returned to the API caller. */
export interface ImportResult {
  assignmentsCreated: number;
  assignmentsSkipped: number;
  usersCreated: number;
  projectsCreated: number;
  errors: string[];
}

/**
 * Upsert a User by email. Creates the user if not found.
 * Returns the user's Keystone id string.
 */
async function upsertUser(
  context: KeystoneContext,
  email: string,
  name: string,
  role: string,
  tenantId: string,
): Promise<string> {
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedRole = VALID_ROLES.includes(role.trim().toUpperCase() as typeof VALID_ROLES[number])
    ? role.trim().toUpperCase()
    : 'EMPLOYEE';

  const existing = await context.sudo().query.User.findMany({
    where: { email: { equals: normalizedEmail } },
    query: 'id',
  });

  if (existing.length > 0) {
    return existing[0].id as string;
  }

  // User does not exist – create with a random placeholder password.
  // In production, trigger a magic-link flow instead.
  const created = await context.sudo().query.User.createOne({
    data: {
      name: name.trim(),
      email: normalizedEmail,
      password: `Temp_${Math.random().toString(36).slice(2)}!`,
      role: normalizedRole,
      tenant: { connect: { id: tenantId } },
    },
    query: 'id',
  });

  return created.id as string;
}

/**
 * Upsert a Tenant by name. Creates it if not found.
 */
async function upsertTenant(context: KeystoneContext, name: string): Promise<string> {
  const trimmedName = name.trim();
  const existing = await context.sudo().query.Tenant.findMany({
    where: { name: { equals: trimmedName } },
    query: 'id',
  });

  if (existing.length > 0) return existing[0].id as string;

  const created = await context.sudo().query.Tenant.createOne({
    data: { name: trimmedName },
    query: 'id',
  });

  return created.id as string;
}

/**
 * Upsert a Project by name within a Tenant.
 */
async function upsertProject(
  context: KeystoneContext,
  name: string,
  tenantId: string,
): Promise<{ id: string; created: boolean }> {
  const trimmedName = name.trim();
  const existing = await context.sudo().query.Project.findMany({
    where: {
      name: { equals: trimmedName },
      tenant: { id: { equals: tenantId } },
    },
    query: 'id',
  });

  if (existing.length > 0) return { id: existing[0].id as string, created: false };

  const created = await context.sudo().query.Project.createOne({
    data: {
      name: trimmedName,
      tenant: { connect: { id: tenantId } },
    },
    query: 'id',
  });

  return { id: created.id as string, created: true };
}

/**
 * Check whether an Assignment (same evaluator + evaluatee + project) already exists
 * to avoid duplicates on re-import.
 */
async function assignmentExists(
  context: KeystoneContext,
  evaluatorId: string,
  evaluateeId: string,
  projectId: string,
): Promise<boolean> {
  const existing = await context.sudo().query.Assignment.findMany({
    where: {
      evaluator: { id: { equals: evaluatorId } },
      evaluatee: { id: { equals: evaluateeId } },
      project: { id: { equals: projectId } },
    },
    query: 'id',
  });
  return existing.length > 0;
}

/**
 * Main import orchestrator.
 * Processes each Excel row and upserts entities, returning a summary.
 */
export async function processImportRows(
  rows: ImportRow[],
  context: KeystoneContext,
): Promise<ImportResult> {
  const result: ImportResult = {
    assignmentsCreated: 0,
    assignmentsSkipped: 0,
    usersCreated: 0,
    projectsCreated: 0,
    errors: [],
  };

  // Caches to avoid redundant DB lookups within the same import batch
  const tenantCache = new Map<string, string>();
  const projectCache = new Map<string, string>();
  const userCache = new Map<string, string>();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowLabel = `Fila ${i + 2}`; // +2 accounts for 1-indexed + header row

    try {
      // --- Validate required fields ---
      for (const col of REQUIRED_COLUMNS) {
        if (!String(row[col]).trim()) {
          throw new Error(`El campo '${col}' está vacío.`);
        }
      }

      const tenantName = row.TenantName.trim();
      const projectName = row.ProjectName.trim();
      const role = row.Role?.trim() || 'EMPLOYEE';

      // --- Tenant ---
      if (!tenantCache.has(tenantName)) {
        tenantCache.set(tenantName, await upsertTenant(context, tenantName));
      }
      const tenantId = tenantCache.get(tenantName)!;

      // --- Project ---
      const projectKey = `${tenantId}::${projectName}`;
      if (!projectCache.has(projectKey)) {
        const { id, created } = await upsertProject(context, projectName, tenantId);
        projectCache.set(projectKey, id);
        if (created) result.projectsCreated++;
      }
      const projectId = projectCache.get(projectKey)!;

      // --- Evaluator ---
      const evalKey = row.EvaluatorEmail.trim().toLowerCase();
      if (!userCache.has(evalKey)) {
        const wasNew = !(await context.sudo().query.User.findMany({ where: { email: { equals: evalKey } }, query: 'id' })).length;
        userCache.set(evalKey, await upsertUser(context, evalKey, row.EvaluatorName, role, tenantId));
        if (wasNew) result.usersCreated++;
      }
      const evaluatorId = userCache.get(evalKey)!;

      // --- Evaluatee ---
      const evaluateeKey = row.EvaluateeEmail.trim().toLowerCase();
      if (!userCache.has(evaluateeKey)) {
        const wasNew = !(await context.sudo().query.User.findMany({ where: { email: { equals: evaluateeKey } }, query: 'id' })).length;
        userCache.set(evaluateeKey, await upsertUser(context, evaluateeKey, row.EvaluateeName, 'EMPLOYEE', tenantId));
        if (wasNew) result.usersCreated++;
      }
      const evaluateeId = userCache.get(evaluateeKey)!;

      // --- Self-assignment guard ---
      if (evaluatorId === evaluateeId) {
        result.errors.push(`${rowLabel}: El evaluador y el evaluado son la misma persona (${evalKey}).`);
        result.assignmentsSkipped++;
        continue;
      }

      // --- Duplicate assignment guard ---
      if (await assignmentExists(context, evaluatorId, evaluateeId, projectId)) {
        result.assignmentsSkipped++;
        continue;
      }

      // --- Create Assignment ---
      await context.sudo().query.Assignment.createOne({
        data: {
          project: { connect: { id: projectId } },
          evaluator: { connect: { id: evaluatorId } },
          evaluatee: { connect: { id: evaluateeId } },
          status: 'PENDING',
        },
      });

      result.assignmentsCreated++;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      result.errors.push(`${rowLabel}: ${message}`);
    }
  }

  return result;
}
