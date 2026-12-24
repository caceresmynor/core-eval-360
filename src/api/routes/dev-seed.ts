import { Hono } from 'hono';

import { ConflictError, ForbiddenError } from '../../domain/errors';
import { successEnvelope } from '../../shared/envelope';
import type { AppEnv } from '../types';

/**
 * Demo-only idempotent seed endpoint (DB-02).
 * Strictly gated by `DEMO_MODE === "true"` (fail-closed: returns 403 otherwise).
 */
export function devSeedRoutes() {
  return new Hono<AppEnv>().post('/dev/seed', async (c) => {
    if (!c.var.config.demoMode) {
      throw new ForbiddenError('El endpoint de seed demo está deshabilitado.');
    }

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
}
