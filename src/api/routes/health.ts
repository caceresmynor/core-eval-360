import { Hono } from 'hono';

import type { IClock } from '../../domain/ports/clock';
import { buildHealthReport } from '../../domain/services/health-service';
import type { AppEnv } from '../types';

/** Public liveness endpoint. Exposes no secrets, configuration values or PII. */
export function healthRoutes(clock: IClock) {
  return new Hono<AppEnv>().get('/health', (c) =>
    c.json(
      buildHealthReport(
        {
          // Equivalent to `Boolean(c.env?.DB)`, but validated by Zod in `loadConfig`.
          dbBound: c.var.config.dbBound,
          requestId: c.var.requestId,
        },
        clock,
      ),
      200,
    ),
  );
}
