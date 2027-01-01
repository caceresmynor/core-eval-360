import { Hono } from 'hono';
import { defineMiddleware } from 'hono/handler';

import { ConflictError, DemoModeDisabledError } from '../../domain/errors';
import { successEnvelope } from '../../shared/envelope';
import { clearSessionCookie, requireAuth, requireRole } from '../middleware/auth';
import type { AppEnv } from '../types';

const requireDemoMode = () =>
  defineMiddleware<AppEnv>(async (c, next) => {
    if (!c.var.config.demoMode) {
      c.var.logger.warn('demo.endpoint.blocked', {
        path: c.req.path,
        method: c.req.method,
        appEnv: c.var.config.appEnv,
      });
      throw new DemoModeDisabledError('El endpoint de demo está deshabilitado.');
    }
    await next();
  });

/**
 * Demo-only endpoints (DB-02, DEMO-01):
 * - POST /api/dev/seed  (gated by DEMO_MODE === "true")
 * - POST /api/dev/reset (double lock: DEMO_MODE === "true" + ADMIN session)
 */
export function devSeedRoutes() {
  const router = new Hono<AppEnv>();

  router.post('/dev/seed', requireDemoMode(), async (c) => {
    const persistence = c.var.container.persistence;
    if (!persistence) {
      throw new ConflictError('La base de datos no está enlazada.');
    }

    const dbStatus = await c.var.container.healthProbe.checkDatabase();
    if (!dbStatus.connected || !dbStatus.schemaReady) {
      throw new ConflictError('El esquema de base de datos aún no está migrado.');
    }

    const summary = await persistence.seedService.run();
    c.var.logger.info('demo.seed.completed', {
      tenantSlug: summary.tenantSlug,
      usersCreated: summary.users.created,
      assignmentsCreated: summary.assignments.created,
    });

    return c.json(successEnvelope(summary, c.var.requestId), 200);
  });

  router.post('/dev/reset', requireDemoMode(), requireAuth(), requireRole('ADMIN'), async (c) => {
    const persistence = c.var.container.persistence;
    if (!persistence) {
      throw new ConflictError('La base de datos no está enlazada.');
    }

    const result = await persistence.seedService.resetDemoData();
    clearSessionCookie(c);
    c.var.logger.info('demo.reset.completed', {
      tenantSlug: result.tenantSlug,
    });

    return c.json(successEnvelope(result, c.var.requestId), 200);
  });

  return router;
}
