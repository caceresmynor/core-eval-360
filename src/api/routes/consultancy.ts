import type { Context } from 'hono';
import { Hono } from 'hono';
import type { z } from 'zod';

import { ConflictError, ValidationError } from '../../domain/errors';
import { successEnvelope } from '../../shared/envelope';
import {
  consultancyCloneToTenantBodySchema,
  consultancyCreateTenantBodySchema,
  consultancySwitchTenantBodySchema,
} from '../../shared/schemas';
import { getVerifiedAuth, requireAuth, requireSuperadmin } from '../middleware/auth';
import type { AppEnv } from '../types';

async function parseJsonBody<T>(c: Context<AppEnv>, schema: z.ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new ValidationError('El cuerpo JSON enviado no es válido.');
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new ValidationError('Los datos enviados no son válidos.', {
      issues: parsed.error.issues.map((i) => ({
        path: i.path.join('.') || '(root)',
        message: i.message,
      })),
    });
  }
  return parsed.data;
}

/**
 * SuperAdmin Multi-Company Consultancy routes (CONSULT-01):
 * - GET  /api/consultancy/tenants
 * - POST /api/consultancy/tenants
 * - POST /api/consultancy/switch-tenant
 * - POST /api/consultancy/projects/:projectId/clone-to-tenant
 */
export function consultancyRoutes() {
  const router = new Hono<AppEnv>();

  router.get('/consultancy/tenants', requireAuth(), requireSuperadmin(), async (c) => {
    const { tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const tenants = await persistence.consultancyService.listTenants(tenantId);
    return c.json(successEnvelope({ tenants, activeTenantId: tenantId }, c.var.requestId), 200);
  });

  router.post('/consultancy/tenants', requireAuth(), requireSuperadmin(), async (c) => {
    const { user, session, tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const body = await parseJsonBody(c, consultancyCreateTenantBodySchema);
    const result = await persistence.consultancyService.createTenant(
      session.tenantId,
      tenantId,
      user.id,
      body,
      c.var.requestId,
    );
    return c.json(successEnvelope(result, c.var.requestId), 201);
  });

  router.post('/consultancy/switch-tenant', requireAuth(), requireSuperadmin(), async (c) => {
    const { user, session } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const body = await parseJsonBody(c, consultancySwitchTenantBodySchema);
    const result = await persistence.consultancyService.switchActiveTenant(
      session.tenantId,
      session.id,
      user.id,
      body.tenantId,
      c.var.requestId,
    );
    return c.json(successEnvelope(result, c.var.requestId), 200);
  });

  router.post(
    '/consultancy/projects/:projectId/clone-to-tenant',
    requireAuth(),
    requireSuperadmin(),
    async (c) => {
      const { user, session, tenantId } = getVerifiedAuth(c);
      const persistence = c.var.container.persistence;
      if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

      const projectId = c.req.param('projectId').trim();
      if (!projectId) throw new ValidationError('Identificador de proyecto inválido.');

      const body = await parseJsonBody(c, consultancyCloneToTenantBodySchema);
      const result = await persistence.consultancyService.cloneProjectToTenant(
        session.tenantId,
        user.id,
        tenantId,
        projectId,
        body,
        c.var.requestId,
      );
      return c.json(successEnvelope(result, c.var.requestId), 201);
    },
  );

  return router;
}
