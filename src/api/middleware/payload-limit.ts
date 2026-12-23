import { bodyLimit } from 'hono/body-limit';
import { defineMiddleware } from 'hono/handler';

import { API_PREFIX, LIMITS } from '../../shared/constants';
import { ERROR_CODES, errorEnvelope } from '../../shared/envelope';
import type { AppEnv } from '../types';

/**
 * Routes allowed to receive larger bodies. Everything else is capped at
 * `LIMITS.jsonBodyBytes` (default-deny for large payloads).
 */
export const UPLOAD_LIMITS: Readonly<Record<string, number>> = {
  [`${API_PREFIX}/import`]: LIMITS.excelUploadBytes,
};

function limiter(maxSize: number) {
  return bodyLimit({
    maxSize,
    onError: (c) =>
      c.json(
        errorEnvelope(
          ERROR_CODES.PAYLOAD_TOO_LARGE,
          'El contenido enviado excede el tamaño permitido.',
          (c.get('requestId') as string | undefined) ?? 'unknown',
          { maxBytes: maxSize },
        ),
        413,
      ),
  });
}

const defaultLimiter = limiter(LIMITS.jsonBodyBytes);
const uploadLimiters = new Map(Object.entries(UPLOAD_LIMITS).map(([path, size]) => [path, limiter(size)]));

/** Applies the per-route payload size limit (docs/SECURITY.md §4). */
export const payloadLimit = () =>
  defineMiddleware<AppEnv>(async (c, next) => {
    const handler = uploadLimiters.get(c.req.path) ?? defaultLimiter;
    return handler(c, next);
  });
