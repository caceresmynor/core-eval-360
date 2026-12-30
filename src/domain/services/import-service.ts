import { IMPORT_EXCEL_HEADERS, USER_ROLES } from '../../shared/constants';
import type { Project, Tenant, User } from '../../shared/entities';
import type { AssignmentRelationship, UserRole } from '../../shared/types';
import { NotFoundError, ValidationError } from '../errors';
import type { IClock } from '../ports/clock';
import type { IIdGenerator } from '../ports/id-generator';
import type {
  IAssignmentRepository,
  IAuditLogRepository,
  IProjectRepository,
  ITenantRepository,
  IUserRepository,
} from '../ports/repositories';
import type { ISpreadsheetReader, SpreadsheetCellValue } from '../ports/spreadsheet';

export interface ImportServiceDeps {
  readonly tenants: ITenantRepository;
  readonly users: IUserRepository;
  readonly projects: IProjectRepository;
  readonly assignments: IAssignmentRepository;
  readonly auditLogs: IAuditLogRepository;
  readonly spreadsheetReader: ISpreadsheetReader;
  readonly clock: IClock;
  readonly idGenerator: IIdGenerator;
}

export interface ImportRowInput {
  readonly row?: number | undefined;
  readonly EvaluatorEmail?: string | undefined;
  readonly EvaluatorName?: string | undefined;
  readonly EvaluateeEmail?: string | undefined;
  readonly EvaluateeName?: string | undefined;
  readonly ProjectName?: string | undefined;
  readonly TenantName?: string | undefined;
  readonly Role?: string | undefined;
  readonly EvaluatorPhone?: string | undefined;
  readonly EvaluateePhone?: string | undefined;
  readonly RelationType?: string | undefined;
  readonly Department?: string | undefined;
  readonly Position?: string | undefined;
  readonly EvaluateeDepartment?: string | undefined;
  readonly EvaluateePosition?: string | undefined;
  readonly EmployeeCode?: string | undefined;
  readonly Gender?: string | undefined;
  readonly HireDate?: string | undefined;
}

export type ImportRowErrorCode =
  | 'INVALID_EMAIL'
  | 'INVALID_PHONE'
  | 'REQUIRED_FIELD'
  | 'INVALID_ROLE'
  | 'INVALID_RELATION_TYPE'
  | 'SELF_ASSIGNMENT_FORBIDDEN'
  | 'CROSS_TENANT_FORBIDDEN'
  | 'EMAIL_BELONGS_TO_OTHER_TENANT';

export interface ImportRowError {
  readonly row: number;
  readonly field: string;
  readonly code: ImportRowErrorCode;
  readonly message: string;
}

export interface ImportSummary {
  readonly success: boolean;
  readonly totalRowsProcessed: number;
  readonly assignmentsCreated: number;
  readonly assignmentsSkipped: number;
  readonly usersCreated: number;
  readonly projectsCreated: number;
  readonly errors: readonly ImportRowError[];
}

export interface ImportExecutionOptions {
  /** Disabled by default for Tenant Admins; reserved for future SuperAdmin onboarding. */
  readonly allowCrossTenantCreation?: boolean | undefined;
  readonly requestId?: string | undefined;
}

interface UserDemographicsInput {
  readonly department?: string | null;
  readonly position?: string | null;
  readonly employeeCode?: string | null;
  readonly gender?: string | null;
  readonly hireDate?: string | null;
}

// Linear-time patterns (no nested quantifiers -> ReDoS-safe).
const SIMPLE_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_FORMAT_PATTERN = /^\+?[0-9]{8,15}$/;
const VALID_ROLES = new Set<string>(USER_ROLES);
const VALID_IMPORT_RELATIONSHIPS = new Set<string>(['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT']);

/** Deterministic non-routable internal email for WhatsApp-only users without corporate email. */
export function buildWhatsappOnlyEmail(normalizedPhone: string): string {
  const digits = normalizedPhone.replace(/\D+/g, '');
  return `wa.${digits}@whatsapp.local`;
}

export function normalizeOptionalPhone(
  raw: string | undefined,
): { readonly valid: true; readonly value: string | null } | { readonly valid: false; readonly value: null } {
  const trimmed = (raw ?? '').trim();
  if (trimmed === '') {
    return { valid: true, value: null };
  }
  const normalized = trimmed.replace(/[\s\-().]+/g, '');
  if (!PHONE_FORMAT_PATTERN.test(normalized)) {
    return { valid: false, value: null };
  }
  return { valid: true, value: normalized };
}

function cleanOptionalText(raw: string | undefined, maxLen = 120): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

function cellToString(cell: SpreadsheetCellValue | undefined): string {
  if (cell === null || cell === undefined) return '';
  return String(cell).trim();
}

function slugify(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base.length >= 2 ? base.slice(0, 64) : `tenant-${Date.now().toString(36)}`;
}

/**
 * Pure bulk import domain service (BACK-01, DIST-01, METH-01, CONSULT-01).
 * - Validates exact headers on row 1 (throws ValidationError -> HTTP 400).
 * - Supports WhatsApp-only rows (empty email + valid international phone -> `wa.<digits>@whatsapp.local`).
 * - Supports optional demographic columns (Department, Position, EmployeeCode, Gender, HireDate).
 * - Uses in-memory Map caches per batch to avoid N+1 queries and remains 100% idempotent.
 */
export class ImportService {
  private readonly deps: ImportServiceDeps;

  constructor(deps: ImportServiceDeps) {
    this.deps = deps;
  }

  async importFromXlsx(
    tenantId: string,
    actorUserId: string,
    fileBytes: Uint8Array,
    options: ImportExecutionOptions = {},
  ): Promise<ImportSummary> {
    const rawRows = await this.deps.spreadsheetReader.readFirstSheet(fileBytes);
    if (rawRows.length === 0) {
      throw new ValidationError('La hoja de cálculo está vacía.');
    }

    const headerRow = rawRows[0] ?? [];
    const normalizedHeaders = headerRow.map((cell) => cellToString(cell));

    const expectedHeaders = [...IMPORT_EXCEL_HEADERS];
    const headerMismatch =
      normalizedHeaders.length < expectedHeaders.length ||
      expectedHeaders.some((expected, idx) => normalizedHeaders.at(idx) !== expected);

    if (headerMismatch) {
      throw new ValidationError(
        `Encabezados inválidos en la Fila 1. Se esperan exactamente: ${expectedHeaders.join(' | ')}.`,
        {
          expected: expectedHeaders,
          received: normalizedHeaders,
        },
      );
    }

    const optIdx = {
      evaluatorPhone: normalizedHeaders.indexOf('EvaluatorPhone'),
      evaluateePhone: normalizedHeaders.indexOf('EvaluateePhone'),
      relationType: normalizedHeaders.indexOf('RelationType'),
      department: normalizedHeaders.indexOf('Department'),
      position: normalizedHeaders.indexOf('Position'),
      evaluateeDepartment: normalizedHeaders.indexOf('EvaluateeDepartment'),
      evaluateePosition: normalizedHeaders.indexOf('EvaluateePosition'),
      employeeCode: normalizedHeaders.indexOf('EmployeeCode'),
      gender: normalizedHeaders.indexOf('Gender'),
      hireDate: normalizedHeaders.indexOf('HireDate'),
    };

    const readOpt = (cells: readonly SpreadsheetCellValue[], index: number): string =>
      index >= 0 ? cellToString(cells.at(index)) : '';

    const dataRows: ImportRowInput[] = [];
    for (let i = 1; i < rawRows.length; i += 1) {
      const cells = rawRows.at(i) ?? [];
      const values = expectedHeaders.map((_, colIndex) => cellToString(cells.at(colIndex)));
      const evaluatorPhone = readOpt(cells, optIdx.evaluatorPhone);
      const evaluateePhone = readOpt(cells, optIdx.evaluateePhone);
      const relationType = readOpt(cells, optIdx.relationType);
      const department = readOpt(cells, optIdx.department);
      const position = readOpt(cells, optIdx.position);
      const evaluateeDepartment = readOpt(cells, optIdx.evaluateeDepartment);
      const evaluateePosition = readOpt(cells, optIdx.evaluateePosition);
      const employeeCode = readOpt(cells, optIdx.employeeCode);
      const gender = readOpt(cells, optIdx.gender);
      const hireDate = readOpt(cells, optIdx.hireDate);

      // Ignore completely blank trailing rows
      if (
        values.every((v) => v === '') &&
        evaluatorPhone === '' &&
        evaluateePhone === '' &&
        relationType === '' &&
        department === '' &&
        position === ''
      ) {
        continue;
      }

      dataRows.push({
        row: i + 1,
        EvaluatorEmail: values[0] ?? '',
        EvaluatorName: values[1] ?? '',
        EvaluateeEmail: values[2] ?? '',
        EvaluateeName: values[3] ?? '',
        ProjectName: values[4] ?? '',
        TenantName: values[5] ?? '',
        Role: values[6] ?? '',
        ...(evaluatorPhone !== '' ? { EvaluatorPhone: evaluatorPhone } : {}),
        ...(evaluateePhone !== '' ? { EvaluateePhone: evaluateePhone } : {}),
        ...(relationType !== '' ? { RelationType: relationType } : {}),
        ...(department !== '' ? { Department: department } : {}),
        ...(position !== '' ? { Position: position } : {}),
        ...(evaluateeDepartment !== '' ? { EvaluateeDepartment: evaluateeDepartment } : {}),
        ...(evaluateePosition !== '' ? { EvaluateePosition: evaluateePosition } : {}),
        ...(employeeCode !== '' ? { EmployeeCode: employeeCode } : {}),
        ...(gender !== '' ? { Gender: gender } : {}),
        ...(hireDate !== '' ? { HireDate: hireDate } : {}),
      });
    }

    if (dataRows.length === 0) {
      throw new ValidationError('El archivo no contiene filas de datos para importar.');
    }

    return this.importRows(tenantId, actorUserId, dataRows, options);
  }

  async importRows(
    tenantId: string,
    actorUserId: string,
    rows: readonly ImportRowInput[],
    options: ImportExecutionOptions = {},
  ): Promise<ImportSummary> {
    if (rows.length === 0) {
      throw new ValidationError('Debes enviar al menos una fila para importar.');
    }

    const sessionTenant = await this.deps.tenants.findById(tenantId);
    if (!sessionTenant) {
      throw new NotFoundError('El espacio de trabajo no existe.');
    }

    const now = this.deps.clock.now();
    const allowCrossTenant = options.allowCrossTenantCreation === true;

    // Pre-warm per-batch Map caches for the session tenant (eliminates N+1 lookups)
    const [existingUsers, existingProjects, existingAssignments] = await Promise.all([
      this.deps.users.listByTenant(tenantId),
      this.deps.projects.listByTenant(tenantId),
      this.deps.assignments.listByTenant(tenantId),
    ]);

    const tenantCache = new Map<string, Tenant>([[sessionTenant.name.trim().toLowerCase(), sessionTenant]]);
    const userCache = new Map<string, User>(existingUsers.map((u) => [u.email.toLowerCase(), u]));
    const projectCache = new Map<string, Project>(
      existingProjects.map((p) => [`${p.tenantId}:${p.name.trim().toLowerCase()}`, p]),
    );
    const assignmentKeySet = new Set<string>(
      existingAssignments.map((a) => `${a.evaluatorId}:${a.evaluateeId}:${a.projectId}`),
    );

    const errors: ImportRowError[] = [];
    let assignmentsCreated = 0;
    let assignmentsSkipped = 0;
    let usersCreated = 0;
    let projectsCreated = 0;

    for (let idx = 0; idx < rows.length; idx += 1) {
      const input = rows.at(idx);
      if (!input) continue;
      const rowNum = input.row ?? idx + 2;

      const rawEvaluatorEmail = (input.EvaluatorEmail ?? '').trim().toLowerCase();
      const evaluatorName = (input.EvaluatorName ?? '').trim();
      const rawEvaluateeEmail = (input.EvaluateeEmail ?? '').trim().toLowerCase();
      const evaluateeName = (input.EvaluateeName ?? '').trim();
      const projectName = (input.ProjectName ?? '').trim();
      const tenantName = (input.TenantName ?? '').trim();
      const rawRole = (input.Role ?? '').trim().toUpperCase();
      const rawRelationType = (input.RelationType ?? '').trim().toUpperCase();

      // Granular row validations (never abort the batch)
      const rowErrors: ImportRowError[] = [];

      const evalPhoneCheck = normalizeOptionalPhone(input.EvaluatorPhone);
      if (!evalPhoneCheck.valid) {
        rowErrors.push({
          row: rowNum,
          field: 'EvaluatorPhone',
          code: 'INVALID_PHONE',
          message: 'El teléfono del evaluador debe tener entre 8 y 15 dígitos (con prefijo + opcional).',
        });
      }

      const targetPhoneCheck = normalizeOptionalPhone(input.EvaluateePhone);
      if (!targetPhoneCheck.valid) {
        rowErrors.push({
          row: rowNum,
          field: 'EvaluateePhone',
          code: 'INVALID_PHONE',
          message: 'El teléfono del evaluado debe tener entre 8 y 15 dígitos (con prefijo + opcional).',
        });
      }

      // WhatsApp-only support: empty email is valid if a valid international phone was supplied.
      let evaluatorEmail = rawEvaluatorEmail;
      let evaluatorWhatsappOnly = false;
      if (!rawEvaluatorEmail) {
        if (evalPhoneCheck.valid && evalPhoneCheck.value !== null) {
          evaluatorEmail = buildWhatsappOnlyEmail(evalPhoneCheck.value);
          evaluatorWhatsappOnly = true;
        } else {
          rowErrors.push({
            row: rowNum,
            field: 'EvaluatorEmail',
            code: 'INVALID_EMAIL',
            message:
              'El correo del evaluador es obligatorio (o ingresa un EvaluatorPhone válido para acceso Solo-WhatsApp).',
          });
        }
      } else if (!SIMPLE_EMAIL_PATTERN.test(rawEvaluatorEmail)) {
        rowErrors.push({
          row: rowNum,
          field: 'EvaluatorEmail',
          code: 'INVALID_EMAIL',
          message: 'El correo del evaluador es obligatorio y debe tener formato válido.',
        });
      }

      if (!evaluatorName) {
        rowErrors.push({
          row: rowNum,
          field: 'EvaluatorName',
          code: 'REQUIRED_FIELD',
          message: 'El nombre del evaluador es obligatorio.',
        });
      }

      let evaluateeEmail = rawEvaluateeEmail;
      let evaluateeWhatsappOnly = false;
      if (!rawEvaluateeEmail) {
        if (targetPhoneCheck.valid && targetPhoneCheck.value !== null) {
          evaluateeEmail = buildWhatsappOnlyEmail(targetPhoneCheck.value);
          evaluateeWhatsappOnly = true;
        } else {
          rowErrors.push({
            row: rowNum,
            field: 'EvaluateeEmail',
            code: 'INVALID_EMAIL',
            message:
              'El correo del evaluado es obligatorio (o ingresa un EvaluateePhone válido para registro Solo-WhatsApp).',
          });
        }
      } else if (!SIMPLE_EMAIL_PATTERN.test(rawEvaluateeEmail)) {
        rowErrors.push({
          row: rowNum,
          field: 'EvaluateeEmail',
          code: 'INVALID_EMAIL',
          message: 'El correo del evaluado es obligatorio y debe tener formato válido.',
        });
      }

      if (!evaluateeName) {
        rowErrors.push({
          row: rowNum,
          field: 'EvaluateeName',
          code: 'REQUIRED_FIELD',
          message: 'El nombre del evaluado es obligatorio.',
        });
      }
      if (!projectName) {
        rowErrors.push({
          row: rowNum,
          field: 'ProjectName',
          code: 'REQUIRED_FIELD',
          message: 'El nombre del proyecto es obligatorio.',
        });
      }
      if (!tenantName) {
        rowErrors.push({
          row: rowNum,
          field: 'TenantName',
          code: 'REQUIRED_FIELD',
          message: 'El nombre de la organización (TenantName) es obligatorio.',
        });
      }

      const resolvedRole: UserRole = rawRole === '' ? 'EMPLOYEE' : (rawRole as UserRole);
      if (rawRole !== '' && !VALID_ROLES.has(rawRole)) {
        rowErrors.push({
          row: rowNum,
          field: 'Role',
          code: 'INVALID_ROLE',
          message: 'El rol debe ser ADMIN, MANAGER o EMPLOYEE.',
        });
      }

      const emailsEqual = Boolean(evaluatorEmail && evaluateeEmail && evaluatorEmail === evaluateeEmail);
      let resolvedRelationship: AssignmentRelationship = emailsEqual ? 'SELF' : 'PEER';

      if (rawRelationType !== '' && !VALID_IMPORT_RELATIONSHIPS.has(rawRelationType)) {
        rowErrors.push({
          row: rowNum,
          field: 'RelationType',
          code: 'INVALID_RELATION_TYPE',
          message: 'RelationType debe ser SELF, MANAGER, PEER o DIRECT_REPORT.',
        });
      } else if (emailsEqual) {
        if (rawRelationType !== '' && rawRelationType !== 'SELF') {
          rowErrors.push({
            row: rowNum,
            field: 'RelationType',
            code: 'SELF_ASSIGNMENT_FORBIDDEN',
            message: 'Cuando evaluador y evaluado coinciden, RelationType debe ser SELF o dejarse vacío.',
          });
        } else {
          resolvedRelationship = 'SELF';
        }
      } else if (rawRelationType === 'SELF') {
        rowErrors.push({
          row: rowNum,
          field: 'RelationType',
          code: 'INVALID_RELATION_TYPE',
          message: 'RelationType = SELF requiere que EvaluatorEmail y EvaluateeEmail sean el mismo correo.',
        });
      } else if (rawRelationType !== '') {
        resolvedRelationship = rawRelationType as AssignmentRelationship;
      }

      const normalizedTenantName = tenantName.toLowerCase();
      let targetTenant = tenantCache.get(normalizedTenantName);
      if (tenantName && !targetTenant) {
        if (!allowCrossTenant) {
          rowErrors.push({
            row: rowNum,
            field: 'TenantName',
            code: 'CROSS_TENANT_FORBIDDEN',
            message: 'TenantName no coincide con la organización de tu sesión.',
          });
        } else {
          const slug = slugify(tenantName);
          targetTenant =
            (await this.deps.tenants.findBySlug(slug)) ??
            (await this.deps.tenants.create({
              id: this.deps.idGenerator.newId(),
              name: tenantName,
              slug,
              now,
            }));
          tenantCache.set(normalizedTenantName, targetTenant);
        }
      }

      if (rowErrors.length > 0 || !targetTenant) {
        errors.push(...rowErrors);
        continue;
      }

      const targetTenantId = targetTenant.id;
      const evaluateeDemographics: UserDemographicsInput = {
        department: cleanOptionalText(input.EvaluateeDepartment ?? input.Department, 120),
        position: cleanOptionalText(input.EvaluateePosition ?? input.Position, 120),
        employeeCode: cleanOptionalText(input.EmployeeCode, 64),
        gender: cleanOptionalText(input.Gender, 32),
        hireDate: cleanOptionalText(input.HireDate, 32),
      };
      const evaluatorDemographics: UserDemographicsInput = emailsEqual
        ? evaluateeDemographics
        : {
            department: input.EvaluateeDepartment ? cleanOptionalText(input.Department, 120) : null,
            position: input.EvaluateePosition ? cleanOptionalText(input.Position, 120) : null,
          };

      // Resolve evaluator (cache -> global email check -> create / update phone & profile)
      const evaluatorResult = await this.resolveOrCreateUser(
        targetTenantId,
        evaluatorEmail,
        evaluatorName,
        resolvedRole,
        evalPhoneCheck.value ?? (emailsEqual ? targetPhoneCheck.value : null),
        evaluatorWhatsappOnly,
        evaluatorDemographics,
        userCache,
        now,
      );
      if (!evaluatorResult.ok) {
        errors.push({
          row: rowNum,
          field: 'EvaluatorEmail',
          code: 'EMAIL_BELONGS_TO_OTHER_TENANT',
          message: 'El correo del evaluador ya está registrado en otra organización.',
        });
        continue;
      }
      if (evaluatorResult.created) usersCreated += 1;

      // Resolve evaluatee (reuse evaluator when SELF; otherwise cache -> lookup -> create)
      const evaluateeResult = emailsEqual
        ? { ok: true as const, user: evaluatorResult.user, created: false }
        : await this.resolveOrCreateUser(
            targetTenantId,
            evaluateeEmail,
            evaluateeName,
            'EMPLOYEE',
            targetPhoneCheck.value,
            evaluateeWhatsappOnly,
            evaluateeDemographics,
            userCache,
            now,
          );
      if (!evaluateeResult.ok) {
        errors.push({
          row: rowNum,
          field: 'EvaluateeEmail',
          code: 'EMAIL_BELONGS_TO_OTHER_TENANT',
          message: 'El correo del evaluado ya está registrado en otra organización.',
        });
        continue;
      }
      if (evaluateeResult.created) usersCreated += 1;

      // Resolve project (cache -> create)
      const projectKey = `${targetTenantId}:${projectName.toLowerCase()}`;
      let project = projectCache.get(projectKey);
      if (!project) {
        const existingProject = await this.deps.projects.findByName(targetTenantId, projectName);
        if (existingProject) {
          project = existingProject;
        } else {
          project = await this.deps.projects.create({
            id: this.deps.idGenerator.newId(),
            tenantId: targetTenantId,
            name: projectName,
            status: 'ACTIVE',
            now,
          });
          projectsCreated += 1;
        }
        projectCache.set(projectKey, project);
      }

      // Resolve assignment idempotently
      const assignmentKey = `${evaluatorResult.user.id}:${evaluateeResult.user.id}:${project.id}`;
      if (assignmentKeySet.has(assignmentKey)) {
        assignmentsSkipped += 1;
        continue;
      }

      const existingAssignment = await this.deps.assignments.findByNaturalKey(
        targetTenantId,
        project.id,
        evaluatorResult.user.id,
        evaluateeResult.user.id,
      );
      if (existingAssignment) {
        assignmentKeySet.add(assignmentKey);
        assignmentsSkipped += 1;
        continue;
      }

      await this.deps.assignments.create({
        id: this.deps.idGenerator.newId(),
        tenantId: targetTenantId,
        projectId: project.id,
        evaluatorId: evaluatorResult.user.id,
        evaluateeId: evaluateeResult.user.id,
        relationship: resolvedRelationship,
        status: 'PENDING',
        now,
      });
      assignmentKeySet.add(assignmentKey);
      assignmentsCreated += 1;
    }

    const summary: ImportSummary = {
      success: errors.length === 0,
      totalRowsProcessed: rows.length,
      assignmentsCreated,
      assignmentsSkipped,
      usersCreated,
      projectsCreated,
      errors,
    };

    // Audit without PII (only counts + requestId)
    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId,
      actorUserId,
      action: 'BULK_IMPORT_EXECUTED',
      resourceType: 'import',
      resourceId: null,
      metadataJson: JSON.stringify({
        totalRowsProcessed: summary.totalRowsProcessed,
        assignmentsCreated: summary.assignmentsCreated,
        assignmentsSkipped: summary.assignmentsSkipped,
        usersCreated: summary.usersCreated,
        projectsCreated: summary.projectsCreated,
        errorCount: summary.errors.length,
      }),
      requestId: options.requestId ?? null,
      now,
    });

    return summary;
  }

  private async resolveOrCreateUser(
    tenantId: string,
    email: string,
    name: string,
    role: UserRole,
    phone: string | null,
    whatsappOnly: boolean,
    demographics: UserDemographicsInput,
    cache: Map<string, User>,
    now: number,
  ): Promise<{ readonly ok: true; readonly user: User; readonly created: boolean } | { readonly ok: false }> {
    const applyProfilePatchIfNeeded = async (existing: User): Promise<User> => {
      const needsPhone = phone !== null && existing.phone !== phone;
      const needsDept =
        demographics.department !== undefined &&
        demographics.department !== null &&
        existing.department !== demographics.department;
      const needsPos =
        demographics.position !== undefined &&
        demographics.position !== null &&
        existing.position !== demographics.position;
      const needsCode =
        demographics.employeeCode !== undefined &&
        demographics.employeeCode !== null &&
        existing.employeeCode !== demographics.employeeCode;
      const needsGender =
        demographics.gender !== undefined &&
        demographics.gender !== null &&
        existing.gender !== demographics.gender;
      const needsHire =
        demographics.hireDate !== undefined &&
        demographics.hireDate !== null &&
        existing.hireDate !== demographics.hireDate;

      if (!needsPhone && !needsDept && !needsPos && !needsCode && !needsGender && !needsHire) {
        return existing;
      }
      const updated = await this.deps.users.updateProfile(tenantId, existing.id, {
        ...(needsPhone ? { phone } : {}),
        ...(needsDept ? { department: demographics.department } : {}),
        ...(needsPos ? { position: demographics.position } : {}),
        ...(needsCode ? { employeeCode: demographics.employeeCode } : {}),
        ...(needsGender ? { gender: demographics.gender } : {}),
        ...(needsHire ? { hireDate: demographics.hireDate } : {}),
        now,
      });
      if (updated) {
        cache.set(email, updated);
        return updated;
      }
      return existing;
    };

    const cached = cache.get(email);
    if (cached) {
      if (cached.tenantId !== tenantId) return { ok: false };
      const synced = await applyProfilePatchIfNeeded(cached);
      return { ok: true, user: synced, created: false };
    }

    const globalUser = await this.deps.users.findByEmailForAuth(email);
    if (globalUser) {
      cache.set(email, globalUser);
      if (globalUser.tenantId !== tenantId) return { ok: false };
      const synced = await applyProfilePatchIfNeeded(globalUser);
      return { ok: true, user: synced, created: false };
    }

    const created = await this.deps.users.create({
      id: this.deps.idGenerator.newId(),
      tenantId,
      email,
      name,
      phone,
      role,
      whatsappOnly,
      department: demographics.department ?? null,
      position: demographics.position ?? null,
      employeeCode: demographics.employeeCode ?? null,
      gender: demographics.gender ?? null,
      hireDate: demographics.hireDate ?? null,
      now,
    });
    cache.set(email, created);
    return { ok: true, user: created, created: true };
  }
}
