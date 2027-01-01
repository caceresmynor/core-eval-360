import type { JsonValue } from './types';

/**
 * Stable, machine-readable error codes exposed by the API.
 * Clients must rely on `code`, never on `message` (which is localisable).
 */
export const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  DEMO_MODE_DISABLED: 'DEMO_MODE_DISABLED',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export interface ErrorBody {
  code: ErrorCode;
  message: string;
  details?: JsonValue;
}

/** Standard error envelope. Never contains stack traces or internal details. */
export interface ErrorEnvelope {
  success: false;
  error: ErrorBody;
  requestId: string;
}

/** Standard success envelope for business endpoints. */
export interface SuccessEnvelope<T> {
  success: true;
  data: T;
  requestId: string;
}

export type ApiEnvelope<T> = SuccessEnvelope<T> | ErrorEnvelope;

export function successEnvelope<T>(data: T, requestId: string): SuccessEnvelope<T> {
  return { success: true, data, requestId };
}

export function errorEnvelope(
  code: ErrorCode,
  message: string,
  requestId: string,
  details?: JsonValue,
): ErrorEnvelope {
  const error: ErrorBody = details === undefined ? { code, message } : { code, message, details };
  return { success: false, error, requestId };
}
