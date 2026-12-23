import { defineMiddleware } from 'hono/handler';

import type { ILogger, LogLevel } from '../../domain/ports/logger';
import { loadConfig } from '../../infra/config';
import type { AppEnv } from '../types';

export type LoggerFactory = (level: LogLevel) => ILogger;

/**
 * Composition-root middleware: validates bindings (Zod) and exposes the
 * request-scoped config and logger (bound to `requestId`) to handlers.
 */
export const requestContext = (createLogger: LoggerFactory) =>
  defineMiddleware<AppEnv>(async (c, next) => {
    const config = loadConfig(c.env);
    c.set('config', config);
    c.set('logger', createLogger(config.logLevel).child({ requestId: c.var.requestId }));
    await next();
  });
