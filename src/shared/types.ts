import type {
  ASSIGNMENT_RELATIONSHIPS,
  ASSIGNMENT_STATUSES,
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

export type UserRole = (typeof USER_ROLES)[number];
export type QuestionType = (typeof QUESTION_TYPES)[number];
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export type AssignmentRelationship = (typeof ASSIGNMENT_RELATIONSHIPS)[number];
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];
export type DistributionChannel = (typeof DISTRIBUTION_CHANNELS)[number];

/** JSON-serialisable value (used for log context and error details). */
export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

/** Public contract of `GET /api/health`. Shared by the API and the SPA. */
export interface HealthResponse {
  status: 'ok';
  service: typeof SERVICE_NAME;
  version: string;
  dbBound: boolean;
  dbConnected: boolean;
  schemaReady: boolean;
  requestId: string;
  timestamp: string;
}
