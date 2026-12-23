import { defineMiddleware } from 'hono/handler';

import type { AppEnv } from '../types';

/**
 * Access log. Only non-sensitive metadata is recorded: the query string is
 * deliberately excluded (it may carry tokens), as are headers, IPs and bodies.
 */
export const requestLogger = () =>
  defineMiddleware<AppEnv>(async (c, next) => {
    const startedAt = Date.now();
    await next();
    const status = c.res.status;
    const entry = {
      method: c.req.method,
      path: c.req.path,
      status,
      durationMs: Date.now() - startedAt,
    };
    // The logger may be missing if config validation failed (handled by onError).
    const logger = c.get('logger') as AppEnv['Variables']['logger'] | undefined;
    if (!logger) return;
    if (status >= 500) logger.error('request.completed', entry);
    else if (status >= 400) logger.warn('request.completed', entry);
    else logger.info('request.completed', entry);
  });
