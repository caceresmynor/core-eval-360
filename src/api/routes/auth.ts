import type { Context } from 'hono';
import { Hono } from 'hono';
import type { z } from 'zod';

import { ConflictError, DemoModeDisabledError, ValidationError } from '../../domain/errors';
import { resolveTenantBranding } from '../../shared/branding';
import { successEnvelope } from '../../shared/envelope';
import {
  loginWithPasswordBodySchema,
  requestMagicLinkBodySchema,
  verifyMagicLinkBodySchema,
} from '../../shared/schemas';
import {
  clearSessionCookie,
  getVerifiedAuth,
  requireAuth,
  resolveBaseUrl,
  setSessionCookie,
} from '../middleware/auth';
import type { AppEnv } from '../types';

async function parseBody<T>(c: Context<AppEnv>, schema: z.ZodType<T>): Promise<T> {
  const raw: unknown = await c.req.json();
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

function clientIpOf(c: Context<AppEnv>): string | undefined {
  const cfIp = c.req.header('cf-connecting-ip');
  if (cfIp) return cfIp.trim();
  const forwarded = c.req.header('x-forwarded-for');
  const first = forwarded?.split(',')[0]?.trim();
  return first && first.length > 0 ? first : undefined;
}

function requirePersistence(c: Context<AppEnv>) {
  const persistence = c.var.container.persistence;
  if (!persistence) {
    throw new ConflictError('La base de datos no está enlazada.');
  }
  return persistence;
}

/**
 * Authentication endpoints (SEC-01):
 * - POST /api/auth/magic-link
 * - POST /api/auth/verify
 * - POST /api/auth/login
 * - POST /api/auth/logout
 * - GET  /api/auth/me
 * - GET  /api/auth/demo-users (gated by DEMO_MODE === "true")
 */
export function authRoutes() {
  const router = new Hono<AppEnv>();

  router.post('/auth/magic-link', async (c) => {
    const body = await parseBody(c, requestMagicLinkBodySchema);
    const { authService } = requirePersistence(c);

    const result = await authService.requestMagicLink(body.email, {
      baseUrl: resolveBaseUrl(c),
      ipAddress: clientIpOf(c),
      requestId: c.var.requestId,
    });

    return c.json(successEnvelope(result, c.var.requestId), 200);
  });

  router.post('/auth/verify', async (c) => {
    const body = await parseBody(c, verifyMagicLinkBodySchema);
    const { authService } = requirePersistence(c);

    const result = await authService.verifyMagicLink(body.token, {
      userAgent: c.req.header('user-agent'),
      requestId: c.var.requestId,
    });

    setSessionCookie(c, result.rawSessionToken);

    return c.json(
      successEnvelope(
        {
          user: {
            id: result.user.id,
            name: result.user.name,
            email: result.user.email,
            role: result.user.role,
            isSuperadmin: result.user.isSuperadmin === true,
          },
          tenant: {
            id: result.tenant.id,
            name: result.tenant.name,
            slug: result.tenant.slug,
            brandingJson: result.tenant.brandingJson,
            branding: resolveTenantBranding(result.tenant.name, result.tenant.brandingJson),
          },
          isSuperadmin: result.user.isSuperadmin === true,
          activeTenantId: result.tenant.id,
          activeTenantName: result.tenant.name,
        },
        c.var.requestId,
      ),
      200,
    );
  });

  router.post('/auth/login', async (c) => {
    const body = await parseBody(c, loginWithPasswordBodySchema);
    const { authService } = requirePersistence(c);

    const result = await authService.loginWithPassword(body.email, body.password, {
      userAgent: c.req.header('user-agent'),
      requestId: c.var.requestId,
    });

    setSessionCookie(c, result.rawSessionToken);

    return c.json(
      successEnvelope(
        {
          user: {
            id: result.user.id,
            name: result.user.name,
            email: result.user.email,
            role: result.user.role,
            isSuperadmin: result.user.isSuperadmin === true,
          },
          tenant: {
            id: result.tenant.id,
            name: result.tenant.name,
            slug: result.tenant.slug,
            brandingJson: result.tenant.brandingJson,
            branding: resolveTenantBranding(result.tenant.name, result.tenant.brandingJson),
          },
          isSuperadmin: result.user.isSuperadmin === true,
          activeTenantId: result.tenant.id,
          activeTenantName: result.tenant.name,
        },
        c.var.requestId,
      ),
      200,
    );
  });

  router.post('/auth/logout', requireAuth(), async (c) => {
    const { user, session } = getVerifiedAuth(c);
    const { authService } = requirePersistence(c);

    await authService.logout(session.tenantId, session.id, user.id, c.var.requestId);
    clearSessionCookie(c);

    return c.json(successEnvelope({ loggedOut: true }, c.var.requestId), 200);
  });

  router.get('/auth/me', requireAuth(), (c) => {
    const { user, tenant } = getVerifiedAuth(c);
    return c.json(
      successEnvelope(
        {
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            isSuperadmin: user.isSuperadmin === true,
          },
          tenant: {
            id: tenant.id,
            name: tenant.name,
            slug: tenant.slug,
            brandingJson: tenant.brandingJson,
            branding: resolveTenantBranding(tenant.name, tenant.brandingJson),
          },
          isSuperadmin: user.isSuperadmin === true,
          activeTenantId: tenant.id,
          activeTenantName: tenant.name,
        },
        c.var.requestId,
      ),
      200,
    );
  });

  router.get('/auth/demo-users', async (c) => {
    if (!c.var.config.demoMode) {
      c.var.logger.warn('demo.endpoint.blocked', {
        path: c.req.path,
        method: c.req.method,
        appEnv: c.var.config.appEnv,
      });
      throw new DemoModeDisabledError('El selector de usuarios demo está deshabilitado.');
    }
    const { authService } = requirePersistence(c);
    const users = await authService.listDemoUsers();
    return c.json(successEnvelope({ users }, c.var.requestId), 200);
  });

  return router;
}
