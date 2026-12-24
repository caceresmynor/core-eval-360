/**
 * Product-wide constants. Pure TypeScript: safe to import from any layer
 * (domain, infra, api and web).
 */

export const SERVICE_NAME = 'core-eval-360' as const;

export const APP_VERSION = '2.0.0-alpha' as const;

export const API_PREFIX = '/api' as const;

export const HEADERS = {
  requestId: 'X-Request-Id',
} as const;

/** Payload size limits (bytes). See docs/SECURITY.md §4. */
export const LIMITS = {
  /** Default limit for JSON and any non-upload request body. */
  jsonBodyBytes: 100 * 1024,
  /** Limit for Excel (.xlsx) uploads. */
  excelUploadBytes: 10 * 1024 * 1024,
} as const;

/** Inbound request IDs are only trusted when they match this safe pattern. */
export const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

export const USER_ROLES = ['ADMIN', 'MANAGER', 'EMPLOYEE'] as const;

export const QUESTION_TYPES = ['RATING', 'OPEN'] as const;

export const PROJECT_STATUSES = ['DRAFT', 'ACTIVE', 'CLOSED'] as const;

export const ASSIGNMENT_RELATIONSHIPS = ['MANAGER', 'PEER', 'DIRECT_REPORT', 'OTHER'] as const;

export const ASSIGNMENT_STATUSES = ['PENDING', 'COMPLETED'] as const;

/** Rating scale bounds for `RATING` questions (inclusive). */
export const RATING_SCALE = { min: 1, max: 7 } as const;

/** Exact, ordered header row of the bulk import Excel template. */
export const IMPORT_EXCEL_HEADERS = [
  'EvaluatorEmail',
  'EvaluatorName',
  'EvaluateeEmail',
  'EvaluateeName',
  'ProjectName',
  'TenantName',
  'Role',
] as const;
