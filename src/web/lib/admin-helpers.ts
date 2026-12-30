import { LIMITS } from '../../shared/constants';
import type { UserRole } from '../../shared/types';
import type {
  AdminAssignmentItemDto,
  AdminProjectSummaryDto,
  ImportRowErrorDto,
  ImportSummaryDto,
} from './api-types';

export const MAX_EXCEL_UPLOAD_BYTES = LIMITS.excelUploadBytes;

export type ExcelValidationErrorCode = 'INVALID_EXTENSION' | 'EMPTY_FILE' | 'FILE_TOO_LARGE';

export type ExcelFileValidationResult =
  | { readonly valid: true }
  | {
      readonly valid: false;
      readonly code: ExcelValidationErrorCode;
      readonly message: string;
    };

export interface FileDescriptor {
  readonly name: string;
  readonly size: number;
}

/**
 * Client-side pre-flight validation for `.xlsx` uploads.
 * Mirrors backend constraints in `src/api/routes/import.ts`.
 */
export function validateExcelFile(file: FileDescriptor): ExcelFileValidationResult {
  const normalizedName = file.name.trim().toLowerCase();
  if (!normalizedName.endsWith('.xlsx')) {
    return {
      valid: false,
      code: 'INVALID_EXTENSION',
      message: 'Solo se permiten archivos con extensión .xlsx.',
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      code: 'EMPTY_FILE',
      message: 'El archivo seleccionado está vacío.',
    };
  }

  if (file.size > MAX_EXCEL_UPLOAD_BYTES) {
    return {
      valid: false,
      code: 'FILE_TOO_LARGE',
      message: 'El archivo excede el tamaño máximo permitido de 10 MB.',
    };
  }

  return { valid: true };
}

export type InterpretedImportResponse =
  | {
      readonly kind: 'success';
      readonly status: 200;
      readonly summary: ImportSummaryDto;
    }
  | {
      readonly kind: 'partial';
      readonly status: 207;
      readonly summary: ImportSummaryDto;
    }
  | {
      readonly kind: 'error';
      readonly status: number;
      readonly code: string;
      readonly message: string;
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isImportRowError(value: unknown): value is ImportRowErrorDto {
  if (!isRecord(value)) return false;
  return (
    typeof Reflect.get(value, 'row') === 'number' &&
    typeof Reflect.get(value, 'field') === 'string' &&
    typeof Reflect.get(value, 'code') === 'string' &&
    typeof Reflect.get(value, 'message') === 'string'
  );
}

function isImportSummary(value: unknown): value is ImportSummaryDto {
  if (!isRecord(value)) return false;
  const errors = Reflect.get(value, 'errors');
  return (
    typeof Reflect.get(value, 'success') === 'boolean' &&
    typeof Reflect.get(value, 'totalRowsProcessed') === 'number' &&
    typeof Reflect.get(value, 'assignmentsCreated') === 'number' &&
    typeof Reflect.get(value, 'assignmentsSkipped') === 'number' &&
    typeof Reflect.get(value, 'usersCreated') === 'number' &&
    typeof Reflect.get(value, 'projectsCreated') === 'number' &&
    Array.isArray(errors) &&
    errors.every((item) => isImportRowError(item))
  );
}

/**
 * Classifies `POST /api/import` responses into full success (200),
 * partial Multi-Status with row errors (207), or structural/auth errors (400/403/etc.).
 */
export function interpretImportResponse(status: number, body: unknown): InterpretedImportResponse {
  if ((status === 200 || status === 207) && isImportSummary(body)) {
    if (status === 207 || body.errors.length > 0) {
      return {
        kind: 'partial',
        status: 207,
        summary: body,
      };
    }
    return {
      kind: 'success',
      status: 200,
      summary: body,
    };
  }

  if (isRecord(body)) {
    const errorObj = Reflect.get(body, 'error');
    if (isRecord(errorObj)) {
      const code = Reflect.get(errorObj, 'code');
      const message = Reflect.get(errorObj, 'message');
      return {
        kind: 'error',
        status,
        code: typeof code === 'string' ? code : 'VALIDATION_ERROR',
        message:
          typeof message === 'string' && message.trim().length > 0
            ? message
            : 'No fue posible procesar el archivo Excel.',
      };
    }
  }

  return {
    kind: 'error',
    status,
    code: status === 413 ? 'PAYLOAD_TOO_LARGE' : 'INTERNAL_ERROR',
    message:
      status === 413
        ? 'El archivo excede el tamaño máximo permitido de 10 MB.'
        : 'Ocurrió un error inesperado al importar el archivo Excel.',
  };
}

export type AdminTabId = 'projects' | 'questionnaire' | 'reports' | 'import' | 'branding' | 'consultancy';

export interface AdminPermissions {
  readonly canAccessAdmin: boolean;
  readonly canViewProjects: boolean;
  readonly canManageProjects: boolean;
  readonly canManageQuestionnaire: boolean;
  readonly canManageBranding: boolean;
  readonly canManageConsultancy: boolean;
  readonly canExportProjects: boolean;
  readonly canViewReports: boolean;
  readonly canImportExcel: boolean;
  readonly canIssueMagicLinks: boolean;
  readonly availableTabs: readonly AdminTabId[];
}

/**
 * Resolves UI capabilities aligned with backend RBAC (`requireRole` + `requireSuperadmin`).
 * - `ADMIN`: full access (projects, questionnaire, 360° reports, export, bulk import, magic links, branding).
 *   When `isSuperadmin === true`, also exposes the Consultancy (`clientes`) tab.
 * - `MANAGER`: projects, metrics, assignment details, and Excel export only.
 * - `EMPLOYEE`: no admin access.
 */
export function getAdminPermissions(role: UserRole, isSuperadmin = false): AdminPermissions {
  if (role === 'ADMIN') {
    const canManageConsultancy = isSuperadmin;
    const availableTabs: AdminTabId[] = ['projects', 'questionnaire', 'reports', 'import', 'branding'];
    if (canManageConsultancy) {
      availableTabs.push('consultancy');
    }
    return {
      canAccessAdmin: true,
      canViewProjects: true,
      canManageProjects: true,
      canManageQuestionnaire: true,
      canManageBranding: true,
      canManageConsultancy,
      canExportProjects: true,
      canViewReports: true,
      canImportExcel: true,
      canIssueMagicLinks: true,
      availableTabs,
    };
  }

  if (role === 'MANAGER') {
    return {
      canAccessAdmin: true,
      canViewProjects: true,
      canManageProjects: false,
      canManageQuestionnaire: false,
      canManageBranding: false,
      canManageConsultancy: false,
      canExportProjects: true,
      canViewReports: false,
      canImportExcel: false,
      canIssueMagicLinks: false,
      availableTabs: ['projects'],
    };
  }

  return {
    canAccessAdmin: false,
    canViewProjects: false,
    canManageProjects: false,
    canManageQuestionnaire: false,
    canManageBranding: false,
    canManageConsultancy: false,
    canExportProjects: false,
    canViewReports: false,
    canImportExcel: false,
    canIssueMagicLinks: false,
    availableTabs: [],
  };
}

export interface GlobalAdminKpis {
  readonly totalProjects: number;
  readonly activeProjects: number;
  readonly totalAssignments: number;
  readonly completedAssignments: number;
  readonly pendingAssignments: number;
  readonly completionRate: number;
}

export function computeGlobalAdminKpis(projects: readonly AdminProjectSummaryDto[]): GlobalAdminKpis {
  let activeProjects = 0;
  let totalAssignments = 0;
  let completedAssignments = 0;
  let pendingAssignments = 0;

  for (const project of projects) {
    if (project.status === 'ACTIVE') activeProjects += 1;
    totalAssignments += project.metrics.totalAssignments;
    completedAssignments += project.metrics.completedAssignments;
    pendingAssignments += project.metrics.pendingAssignments;
  }

  const completionRate =
    totalAssignments === 0 ? 0 : Math.round((completedAssignments / totalAssignments) * 10000) / 100;

  return {
    totalProjects: projects.length,
    activeProjects,
    totalAssignments,
    completedAssignments,
    pendingAssignments,
    completionRate,
  };
}

export interface PendingEvaluatorSummary {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly pendingCount: number;
}

export function extractPendingEvaluators(
  assignments: readonly AdminAssignmentItemDto[],
): readonly PendingEvaluatorSummary[] {
  const byId = new Map<string, { id: string; name: string; email: string; pendingCount: number }>();

  for (const item of assignments) {
    if (item.status !== 'PENDING') continue;
    const current = byId.get(item.evaluator.id);
    if (current) {
      current.pendingCount += 1;
    } else {
      byId.set(item.evaluator.id, {
        id: item.evaluator.id,
        name: item.evaluator.name,
        email: item.evaluator.email,
        pendingCount: 1,
      });
    }
  }

  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export function extractFilenameFromContentDisposition(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const match = /filename="?([^";]+)"?/i.exec(header);
  const extracted = match?.[1]?.trim();
  return extracted && extracted.length > 0 ? extracted : fallback;
}
