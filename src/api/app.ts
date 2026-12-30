import { Hono } from 'hono';

import type { IClock } from '../domain/ports/clock';
import type { ICryptoService } from '../domain/ports/crypto';
import type { IIdGenerator } from '../domain/ports/id-generator';
import type { IMailer } from '../domain/ports/mailer';
import { ConsoleLogger, type LogSink } from '../infra/logging/console-logger';
import { cryptoIdGenerator, systemClock } from '../infra/system/system';
import { API_PREFIX } from '../shared/constants';
import { createErrorHandler, notFoundHandler } from './middleware/error-handler';
import { payloadLimit } from './middleware/payload-limit';
import { requestContext, type LoggerFactory } from './middleware/request-context';
import { requestId } from './middleware/request-id';
import { requestLogger } from './middleware/request-logger';
import { securityHeaders } from './middleware/security-headers';
import { adminProjectRoutes } from './routes/admin-projects';
import { authRoutes } from './routes/auth';
import { consultancyRoutes } from './routes/consultancy';
import { devSeedRoutes } from './routes/dev-seed';
import { evaluationRoutes } from './routes/evaluations';
import { healthRoutes } from './routes/health';
import { importRoutes } from './routes/import';
import type { AppEnv } from './types';

export interface AppDependencies {
  clock?: IClock;
  idGenerator?: IIdGenerator;
  crypto?: ICryptoService;
  mailer?: IMailer;
  /** Overrides the log destination (used by tests). */
  logSink?: LogSink;
}

/**
 * Composition root of the HTTP adapter. Wires infrastructure adapters into
 * domain ports. A future Node.js 22 / PostgreSQL deployment reuses this app
 * with a different composition of adapters (see docs/CONTEXT.md §5).
 */
export function createApp(deps: AppDependencies = {}) {
  const clock = deps.clock ?? systemClock;
  const idGenerator = deps.idGenerator ?? cryptoIdGenerator;
  const createLogger: LoggerFactory = (level) =>
    new ConsoleLogger(deps.logSink ? { level, sink: deps.logSink } : { level });
  const fallbackLogger = createLogger('info');

  const app = new Hono<AppEnv>();

  // Order matters: correlation → security headers → context → access log → limits.
  app.use('*', requestId());
  app.use('*', securityHeaders());
  app.use(
    '*',
    requestContext(createLogger, {
      clock,
      idGenerator,
      ...(deps.crypto ? { crypto: deps.crypto } : {}),
      ...(deps.mailer ? { mailer: deps.mailer } : {}),
    }),
  );
  app.use('*', requestLogger());
  app.use('*', payloadLimit());

  app.route(API_PREFIX, healthRoutes(clock));
  app.route(API_PREFIX, devSeedRoutes());
  app.route(API_PREFIX, authRoutes());
  app.route(API_PREFIX, evaluationRoutes());
  app.route(API_PREFIX, adminProjectRoutes());
  app.route(API_PREFIX, consultancyRoutes());
  app.route(API_PREFIX, importRoutes());

  app.onError(createErrorHandler(fallbackLogger));
  app.notFound(notFoundHandler);

  return app;
}

export type App = ReturnType<typeof createApp>;
