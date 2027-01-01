import { Hono } from 'hono';

import type { IClock } from '../../domain/ports/clock';
import { buildHealthReport } from '../../domain/services/health-service';
import type { AppEnv } from '../types';

/** Public liveness endpoint. Exposes no secrets, configuration values or PII. */
export function healthRoutes(clock: IClock) {
  return new Hono<AppEnv>().get('/health', async (c) => {
    const dbStatus = await c.var.container.healthProbe.checkDatabase();
    return c.json(
      buildHealthReport(
        {
          appEnv: c.var.config.appEnv,
          demoMode: c.var.config.demoMode,
          dbBound: c.var.config.dbBound,
          dbConnected: dbStatus.connected,
          schemaReady: dbStatus.schemaReady,
          requestId: c.var.requestId,
        },
        clock,
      ),
      200,
    );
  });
}
