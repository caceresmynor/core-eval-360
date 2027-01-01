import type { Context, ErrorHandler, NotFoundHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

import { isAppError } from '../../domain/errors';
import type { ILogger } from '../../domain/ports/logger';
import { ERROR_CODES, errorEnvelope, type ErrorCode } from '../../shared/envelope';
import type { AppEnv } from '../types';

/** Transport mapping of domain error codes → HTTP status (domain stays HTTP-agnostic). */
export const STATUS_BY_CODE = new Map<ErrorCode, ContentfulStatusCode>([
  ['VALIDATION_ERROR', 400],
  ['UNAUTHORIZED', 401],
  ['FORBIDDEN', 403],
  ['DEMO_MODE_DISABLED', 403],
  ['NOT_FOUND', 404],
  ['CONFLICT', 409],
  ['PAYLOAD_TOO_LARGE', 413],
  ['TOO_MANY_REQUESTS', 429],
  ['INTERNAL_ERROR', 500],
]);

const CODE_BY_HTTP_STATUS = new Map<number, ErrorCode>([
  [400, ERROR_CODES.VALIDATION_ERROR],
  [401, ERROR_CODES.UNAUTHORIZED],
  [403, ERROR_CODES.FORBIDDEN],
  [404, ERROR_CODES.NOT_FOUND],
  [409, ERROR_CODES.CONFLICT],
  [413, ERROR_CODES.PAYLOAD_TOO_LARGE],
  [429, ERROR_CODES.TOO_MANY_REQUESTS],
]);

const PUBLIC_MESSAGES = new Map<ErrorCode, string>([
  ['VALIDATION_ERROR', 'La solicitud no es válida.'],
  ['UNAUTHORIZED', 'Autenticación requerida.'],
  ['FORBIDDEN', 'No tienes permisos para realizar esta acción.'],
  ['DEMO_MODE_DISABLED', 'Esta funcionalidad de demostración está deshabilitada en este entorno.'],
  ['NOT_FOUND', 'El recurso solicitado no existe.'],
  ['CONFLICT', 'El recurso entra en conflicto con el estado actual.'],
  ['PAYLOAD_TOO_LARGE', 'El contenido enviado excede el tamaño permitido.'],
  ['TOO_MANY_REQUESTS', 'Demasiadas solicitudes. Intenta nuevamente en unos minutos.'],
  ['INTERNAL_ERROR', 'Ocurrió un error interno. Intenta nuevamente más tarde.'],
]);

function statusFor(code: ErrorCode): ContentfulStatusCode {
  return STATUS_BY_CODE.get(code) ?? 500;
}

function publicMessageFor(code: ErrorCode): string {
  return PUBLIC_MESSAGES.get(code) ?? 'Ocurrió un error interno. Intenta nuevamente más tarde.';
}

function requestIdOf(c: Context<AppEnv>): string {
  const id: unknown = c.get('requestId');
  return typeof id === 'string' && id.length > 0 ? id : 'unknown';
}

/**
 * Global error handler. Maps `AppError` to the standard envelope and turns any
 * other failure into a generic 500. Stack traces, internal messages and causes
 * are logged server-side only (redacted) and NEVER returned to the client.
 */
export const createErrorHandler =
  (fallbackLogger: ILogger): ErrorHandler<AppEnv> =>
  (err, c) => {
    const requestId = requestIdOf(c);
    const maybeLogger: unknown = c.get('logger');
    const logger =
      typeof maybeLogger === 'object' && maybeLogger !== null && 'error' in maybeLogger
        ? (maybeLogger as ILogger)
        : fallbackLogger.child({ requestId });

    if (isAppError(err)) {
      logger.warn('request.app_error', { code: err.code, errorName: err.name });
      return c.json(errorEnvelope(err.code, err.message, requestId, err.details), statusFor(err.code));
    }

    if (err instanceof HTTPException && err.status < 500) {
      const code = CODE_BY_HTTP_STATUS.get(err.status) ?? ERROR_CODES.VALIDATION_ERROR;
      logger.warn('request.http_exception', { status: err.status, code });
      return c.json(errorEnvelope(code, publicMessageFor(code), requestId), statusFor(code));
    }

    if (err instanceof SyntaxError) {
      logger.warn('request.malformed_json', { code: ERROR_CODES.VALIDATION_ERROR });
      return c.json(
        errorEnvelope(
          ERROR_CODES.VALIDATION_ERROR,
          publicMessageFor(ERROR_CODES.VALIDATION_ERROR),
          requestId,
        ),
        400,
      );
    }

    logger.error('request.unhandled_error', { error: err });
    return c.json(
      errorEnvelope(ERROR_CODES.INTERNAL_ERROR, publicMessageFor(ERROR_CODES.INTERNAL_ERROR), requestId),
      500,
    );
  };

/** JSON 404 for unknown API routes. */
export const notFoundHandler: NotFoundHandler<AppEnv> = (c) =>
  c.json(errorEnvelope(ERROR_CODES.NOT_FOUND, 'La ruta solicitada no existe.', requestIdOf(c)), 404);
