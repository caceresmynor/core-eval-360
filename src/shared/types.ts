import type {
  APP_ENVIRONMENTS,
  ASSIGNMENT_RELATIONSHIPS,
  ASSIGNMENT_STATUSES,
  BRAND_THEME_PALETTES,
  DISTRIBUTION_CHANNELS,
  PROJECT_STATUSES,
  QUESTION_TYPES,
  SERVICE_NAME,
  USER_ROLES,
} from './constants';

/** Nominal ("branded") type helper to avoid mixing structurally identical IDs. */
export type Brand<T, B extends string> = T & { readonly __brand: B };

export type TenantId = Brand<string, 'TenantId'>;
export type UserId = Brand<string, 'UserId'>;
export type RequestId = Brand<string, 'RequestId'>;

/** Unix epoch in milliseconds. */
export type UnixMillis = Brand<number, 'UnixMillis'>;

export type AppEnvironment = (typeof APP_ENVIRONMENTS)[number];
export type UserRole = (typeof USER_ROLES)[number];
export type QuestionType = (typeof QUESTION_TYPES)[number];
export type QuestionnaireQuestionType = 'SCALE' | 'TEXT';
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export type AssignmentRelationship = (typeof ASSIGNMENT_RELATIONSHIPS)[number];
export type RelationType = AssignmentRelationship;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];
export type DistributionChannel = (typeof DISTRIBUTION_CHANNELS)[number];
export type BrandThemePalette = (typeof BRAND_THEME_PALETTES)[number];

export type WeightedPerspectiveKey = 'MANAGER' | 'DIRECT_REPORT' | 'PEER';

/** Configured perspective weights for third-party 360° score (must sum to 100; SELF is always 0%). */
export interface PerspectiveWeights {
  readonly MANAGER: number;
  readonly DIRECT_REPORT: number;
  readonly PEER: number;
}

export type EvaluationScope = '360' | '270' | 'PARTIAL';

export type JohariClassification = 'BLIND_SPOT' | 'HIDDEN_STRENGTH' | 'ALIGNED';

/** Optional custom labels for numeric rating scale values (e.g. `{"1":"Nunca",...,"7":"Siempre"}`). */
export type ScaleLabels = Readonly<Record<string, string>>;

/** Resolved White-Label branding configuration for a Tenant (stored in `tenants.branding_json`). */
export interface TenantBranding {
  readonly organizationName: string;
  readonly subtitle: string;
  readonly badgeText: string;
  readonly themePalette: BrandThemePalette;
}

/** JSON-serialisable value (used for log context and error details). */
export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

/** Public contract of `GET /api/health`. Shared by the API and the SPA. */
export interface HealthResponse {
  status: 'ok';
  service: typeof SERVICE_NAME;
  version: string;
  appEnv: AppEnvironment;
  demoMode: boolean;
  dbBound: boolean;
  dbConnected: boolean;
  schemaReady: boolean;
  requestId: string;
  timestamp: string;
}
