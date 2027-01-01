/**
 * Product-wide constants. Pure TypeScript: safe to import from any layer
 * (domain, infra, api and web).
 */

export const SERVICE_NAME = 'core-eval-360' as const;

export const APP_VERSION = '2.0.0-rc.1' as const;

export const APP_ENVIRONMENTS = ['development', 'test', 'preview', 'demo', 'production'] as const;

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

export const ASSIGNMENT_RELATIONSHIPS = ['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT', 'OTHER'] as const;

export const ASSIGNMENT_STATUSES = ['PENDING', 'COMPLETED'] as const;

/** Rating scale bounds for `RATING` questions (inclusive). */
export const RATING_SCALE = { min: 1, max: 7 } as const;

/** Authentication and session policy defaults (see docs/SECURITY.md §2). */
export const AUTH = {
  sessionCookieName: 'ce360_session',
  magicLinkTtlMs: 15 * 60 * 1000,
  adminMagicLinkTtlMs: 72 * 60 * 60 * 1000,
  sessionTtlMs: 7 * 24 * 60 * 60 * 1000,
  magicLinkRateWindowMs: 15 * 60 * 1000,
  magicLinkRateMaxRequests: 5,
  openAnswerMaxLength: 2_000,
} as const;

export const DISTRIBUTION_CHANNELS = ['email', 'whatsapp', 'both'] as const;

/** Exact, ordered required header row of the bulk import Excel file (7 columns). */
export const IMPORT_EXCEL_HEADERS = [
  'EvaluatorEmail',
  'EvaluatorName',
  'EvaluateeEmail',
  'EvaluateeName',
  'ProjectName',
  'TenantName',
  'Role',
] as const;

/** Optional columns supported for WhatsApp 1-click, explicit 360° relationship & demographics (columns 8-15). */
export const IMPORT_OPTIONAL_HEADERS = [
  'EvaluatorPhone',
  'EvaluateePhone',
  'RelationType',
  'Department',
  'Position',
  'EmployeeCode',
  'Gender',
  'HireDate',
] as const;

/** Full header row included in the downloadable official Excel template. */
export const IMPORT_TEMPLATE_HEADERS = [...IMPORT_EXCEL_HEADERS, ...IMPORT_OPTIONAL_HEADERS] as const;

/** Curated CSP-safe White-Label brand theme palettes (`[data-brand-theme="..."]`). */
export const BRAND_THEME_PALETTES = ['blue', 'indigo', 'emerald', 'teal', 'slate', 'rose'] as const;
