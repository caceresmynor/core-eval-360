import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { defineMiddleware } from 'hono/handler';

import { ForbiddenError, UnauthorizedError } from '../../domain/errors';
import { AUTH } from '../../shared/constants';
import type { Session, Tenant, User } from '../../shared/entities';
import type { UserRole } from '../../shared/types';
import type { AppEnv } from '../types';

export interface VerifiedAuth {
  readonly user: User;
  readonly session: Session;
  readonly tenant: Tenant;
  readonly tenantId: string;
}

function isHttpsRequest(c: Context<AppEnv>): boolean {
  const forwarded = c.req.header('x-forwarded-proto');
  if (forwarded?.split(',')[0]?.trim().toLowerCase() === 'https') return true;
  try {
    return new URL(c.req.url).protocol === 'https:';
  } catch {
    return false;
  }
}

/** Sets the `ce360_session` cookie with HttpOnly, SameSite=Lax, Path=/ and Secure under HTTPS. */
export function setSessionCookie(c: Context<AppEnv>, rawToken: string): void {
  const secure = isHttpsRequest(c) || c.var.config.appEnv === 'production';
  setCookie(c, AUTH.sessionCookieName, rawToken, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    secure,
    maxAge: Math.floor(AUTH.sessionTtlMs / 1000),
  });
}

/** Expires the `ce360_session` cookie on logout. */
export function clearSessionCookie(c: Context<AppEnv>): void {
  const secure = isHttpsRequest(c) || c.var.config.appEnv === 'production';
  deleteCookie(c, AUTH.sessionCookieName, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    secure,
  });
}

/** Resolves the public base URL from `APP_BASE_URL`, `Origin` header or request URL. */
export function resolveBaseUrl(c: Context<AppEnv>): string {
  if (c.var.config.appBaseUrl) {
    return c.var.config.appBaseUrl;
  }
  const origin = c.req.header('origin');
  if (origin) {
    try {
      const parsed = new URL(origin);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // Fall back to request URL
    }
  }
  return new URL(c.req.url).origin;
}

/** Extracts the authenticated context after `requireAuth`. Throws 401 if missing. */
export function getVerifiedAuth(c: Context<AppEnv>): VerifiedAuth {
  const user = c.get('authUser');
  const session = c.get('authSession');
  const tenant = c.get('authTenant');
  const tenantId = c.get('tenantId');
  if (!user || !session || !tenant || !tenantId) {
    throw new UnauthorizedError();
  }
  return { user, session, tenant, tenantId };
}

/**
 * Validates the `ce360_session` cookie against the database and binds
 * `authUser`, `authSession`, `authTenant` and `tenantId` to the Hono context.
 * Zero-Trust: `tenantId` ALWAYS comes from the verified server session.
 */
export const requireAuth = () =>
  defineMiddleware<AppEnv>(async (c, next) => {
    const rawToken = getCookie(c, AUTH.sessionCookieName);
    if (!rawToken) {
      throw new UnauthorizedError();
    }

    const persistence = c.var.container.persistence;
    if (!persistence) {
      throw new UnauthorizedError();
    }

    const auth = await persistence.authService.getSessionUser(rawToken);
    if (!auth) {
      clearSessionCookie(c);
      throw new UnauthorizedError('Tu sesión es inválida o ha expirado.');
    }

    c.set('authUser', auth.user);
    c.set('authSession', auth.session);
    c.set('authTenant', auth.tenant);
    c.set('tenantId', auth.tenant.id);

    await next();
  });

/**
 * Default-deny RBAC middleware. Must run after `requireAuth()`.
 * Absence of an explicitly allowed role always returns 403 Forbidden.
 */
export const requireRole = (...allowedRoles: readonly UserRole[]) => {
  const allowed = new Set<UserRole>(allowedRoles);
  return defineMiddleware<AppEnv>(async (c, next) => {
    const { user } = getVerifiedAuth(c);
    if (!allowed.has(user.role)) {
      throw new ForbiddenError('No tienes permisos para acceder a este recurso.');
    }
    await next();
  });
};

/**
 * Strict SuperAdmin guard for Multi-Company Consultancy endpoints (`/api/consultancy/*`).
 * Regular tenant `ADMIN` accounts always receive 403 Forbidden.
 */
export const requireSuperadmin = () =>
  defineMiddleware<AppEnv>(async (c, next) => {
    const { user } = getVerifiedAuth(c);
    if (user.isSuperadmin !== true) {
      throw new ForbiddenError('Este recurso requiere permisos de SuperAdmin de Consultora.');
    }
    await next();
  });
