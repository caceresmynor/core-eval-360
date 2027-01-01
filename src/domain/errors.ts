import { ERROR_CODES, type ErrorCode } from '../shared/envelope';
import type { JsonValue } from '../shared/types';

/**
 * Base class for every expected (business) error raised by the domain.
 *
 * - `code` is a stable, machine-readable identifier mapped to HTTP status by the API layer.
 * - `message` must be safe to show to end users (no internal details, no PII).
 * - `details` is optional, JSON-serialisable and must not contain secrets or PII.
 *
 * The domain is transport-agnostic: HTTP status mapping lives in `src/api/`.
 */
export abstract class AppError extends Error {
  abstract readonly code: ErrorCode;
  readonly details: JsonValue | undefined;

  protected constructor(message: string, details?: JsonValue, options?: { cause?: unknown }) {
    super(message, options);
    this.name = new.target.name;
    this.details = details;
  }
}

export class ValidationError extends AppError {
  readonly code = ERROR_CODES.VALIDATION_ERROR;

  constructor(message = 'Los datos enviados no son válidos.', details?: JsonValue) {
    super(message, details);
  }
}

export class UnauthorizedError extends AppError {
  readonly code = ERROR_CODES.UNAUTHORIZED;

  constructor(message = 'Autenticación requerida.') {
    super(message);
  }
}

export class ForbiddenError extends AppError {
  readonly code = ERROR_CODES.FORBIDDEN;

  constructor(message = 'No tienes permisos para realizar esta acción.') {
    super(message);
  }
}

export class DemoModeDisabledError extends AppError {
  readonly code = ERROR_CODES.DEMO_MODE_DISABLED;

  constructor(message = 'Esta funcionalidad de demostración está deshabilitada en este entorno.') {
    super(message);
  }
}

export class NotFoundError extends AppError {
  readonly code = ERROR_CODES.NOT_FOUND;

  constructor(message = 'El recurso solicitado no existe.') {
    super(message);
  }
}

export class ConflictError extends AppError {
  readonly code = ERROR_CODES.CONFLICT;

  constructor(message = 'El recurso entra en conflicto con el estado actual.', details?: JsonValue) {
    super(message, details);
  }
}

export class RateLimitError extends AppError {
  readonly code = ERROR_CODES.TOO_MANY_REQUESTS;

  constructor(message = 'Demasiadas solicitudes. Intenta nuevamente en unos minutos.', details?: JsonValue) {
    super(message, details);
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}
