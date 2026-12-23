import { defineMiddleware } from 'hono/handler';

import { HEADERS, REQUEST_ID_PATTERN } from '../../shared/constants';
import type { AppEnv } from '../types';

/**
 * Assigns a correlation ID to every request.
 * An inbound `X-Request-Id` is reused only if it matches a strict safe pattern
 * (prevents log injection); otherwise a new UUID is generated.
 */
export const requestId = () =>
  defineMiddleware<AppEnv>(async (c, next) => {
    const inbound = c.req.header(HEADERS.requestId);
    const id = inbound && REQUEST_ID_PATTERN.test(inbound) ? inbound : crypto.randomUUID();
    c.set('requestId', id);
    await next();
    c.res.headers.set(HEADERS.requestId, id);
  });
