import { getBrandPaletteHex, resolveTenantBranding } from '../../shared/branding';
import { AUTH } from '../../shared/constants';
import type { Session, Tenant, User } from '../../shared/entities';
import type { UserRole } from '../../shared/types';
import { RateLimitError, UnauthorizedError } from '../errors';
import type { IClock } from '../ports/clock';
import type { ICryptoService } from '../ports/crypto';
import type { IIdGenerator } from '../ports/id-generator';
import type { IMailer } from '../ports/mailer';
import type {
  IAuditLogRepository,
  IMagicLinkRepository,
  ISessionRepository,
  ITenantRepository,
  IUserRepository,
} from '../ports/repositories';
import { DEMO_TENANT } from './seed-service';

export interface AuthServiceDeps {
  readonly tenants: ITenantRepository;
  readonly users: IUserRepository;
  readonly sessions: ISessionRepository;
  readonly magicLinks: IMagicLinkRepository;
  readonly auditLogs: IAuditLogRepository;
  readonly crypto: ICryptoService;
  readonly mailer: IMailer;
  readonly clock: IClock;
  readonly idGenerator: IIdGenerator;
  readonly emailMode: 'preview' | 'resend';
  readonly demoMode: boolean;
}

export interface RequestMagicLinkMetadata {
  readonly baseUrl: string;
  readonly ipAddress?: string | undefined;
  readonly requestId?: string | undefined;
}

export interface RequestMagicLinkResult {
  readonly message: string;
  readonly previewUrl?: string;
}

export interface AuthSessionMetadata {
  readonly userAgent?: string | undefined;
  readonly requestId?: string | undefined;
}

export interface AuthenticatedContext {
  readonly session: Session;
  readonly user: User;
  readonly tenant: Tenant;
}

export interface LoginResult extends AuthenticatedContext {
  readonly rawSessionToken: string;
}

export interface DemoUserSummary {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: UserRole;
}

const GENERIC_MAGIC_LINK_MESSAGE =
  'Si el correo corresponde a una cuenta activa, recibirás un enlace de acceso en los próximos minutos.';

/**
 * Pure domain authentication service (SEC-01).
 * Zero infrastructure imports: crypto, clock, IDs, mailer and persistence are injected via ports.
 */
export class AuthService {
  private readonly deps: AuthServiceDeps;

  constructor(deps: AuthServiceDeps) {
    this.deps = deps;
  }

  async requestMagicLink(email: string, metadata: RequestMagicLinkMetadata): Promise<RequestMagicLinkResult> {
    const now = this.deps.clock.now();
    const sinceMs = now - AUTH.magicLinkRateWindowMs;
    const ipHash = metadata.ipAddress ? await this.deps.crypto.sha256Hex(metadata.ipAddress) : null;

    if (ipHash) {
      const recentByIp = await this.deps.magicLinks.countRecentByIpHash(ipHash, sinceMs);
      if (recentByIp >= AUTH.magicLinkRateMaxRequests) {
        throw new RateLimitError();
      }
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.deps.users.findByEmailForAuth(normalizedEmail);

    if (!user?.isActive) {
      return { message: GENERIC_MAGIC_LINK_MESSAGE };
    }

    const recentByUser = await this.deps.magicLinks.countRecentByUser(user.tenantId, user.id, sinceMs);
    if (recentByUser >= AUTH.magicLinkRateMaxRequests) {
      throw new RateLimitError();
    }

    const tenant = await this.deps.tenants.findById(user.tenantId);
    if (!tenant) {
      return { message: GENERIC_MAGIC_LINK_MESSAGE };
    }

    const rawToken = this.deps.crypto.generateToken();
    const tokenHash = await this.deps.crypto.sha256Hex(rawToken);
    const expiresAt = now + AUTH.magicLinkTtlMs;
    const tokenId = this.deps.idGenerator.newId();

    await this.deps.magicLinks.create({
      id: tokenId,
      tenantId: user.tenantId,
      userId: user.id,
      tokenHash,
      expiresAt,
      createdIpHash: ipHash,
      now,
    });

    const baseUrl = metadata.baseUrl.replace(/\/+$/, '');
    const magicLinkUrl = `${baseUrl}/auth/verify?token=${encodeURIComponent(rawToken)}`;

    const branding = resolveTenantBranding(tenant.name, tenant.brandingJson);
    const paletteHex = getBrandPaletteHex(branding.themePalette);

    const mailResult = await this.deps.mailer.sendMagicLink({
      toEmail: user.email,
      toName: user.name,
      tenantName: branding.organizationName,
      magicLinkUrl,
      expiresInMinutes: Math.round(AUTH.magicLinkTtlMs / 60_000),
      brandColorHex: paletteHex.primary,
      brandSoftBgHex: paletteHex.softBg,
      brandSoftTextHex: paletteHex.softText,
    });

    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId: user.tenantId,
      actorUserId: user.id,
      action: 'AUTH_MAGIC_LINK_REQUESTED',
      resourceType: 'magic_link_token',
      resourceId: tokenId,
      metadataJson: JSON.stringify({
        mode: mailResult.mode,
        deliveryStatus: mailResult.status,
        ...(mailResult.httpStatus !== undefined ? { httpStatus: mailResult.httpStatus } : {}),
        ...(mailResult.errorCode !== undefined ? { errorCode: mailResult.errorCode } : {}),
      }),
      requestId: metadata.requestId ?? null,
      now,
    });

    const exposePreview =
      this.deps.emailMode === 'preview' && this.deps.demoMode && mailResult.previewUrl !== undefined;

    return exposePreview
      ? { message: GENERIC_MAGIC_LINK_MESSAGE, previewUrl: mailResult.previewUrl }
      : { message: GENERIC_MAGIC_LINK_MESSAGE };
  }

  async verifyMagicLink(rawToken: string, metadata: AuthSessionMetadata): Promise<LoginResult> {
    const trimmed = rawToken.trim();
    if (trimmed.length < 16) {
      throw new UnauthorizedError('El enlace de acceso es inválido o ha expirado.');
    }

    const now = this.deps.clock.now();
    const tokenHash = await this.deps.crypto.sha256Hex(trimmed);
    const tokenRecord = await this.deps.magicLinks.findByTokenHash(tokenHash);

    if (
      !tokenRecord ||
      !this.deps.crypto.constantTimeEqual(tokenRecord.tokenHash, tokenHash) ||
      tokenRecord.usedAt !== null ||
      tokenRecord.expiresAt <= now
    ) {
      throw new UnauthorizedError('El enlace de acceso es inválido o ha expirado.');
    }

    const user = await this.deps.users.findById(tokenRecord.tenantId, tokenRecord.userId);
    if (!user?.isActive) {
      throw new UnauthorizedError('La cuenta no se encuentra activa.');
    }

    const tenant = await this.deps.tenants.findById(user.tenantId);
    if (!tenant) {
      throw new UnauthorizedError('El espacio de trabajo no está disponible.');
    }

    // Atomic single-use check: prevents concurrent replay.
    const consumed = await this.deps.magicLinks.markUsed(tokenRecord.tenantId, tokenRecord.id, now);
    if (!consumed) {
      throw new UnauthorizedError('El enlace de acceso ya fue utilizado.');
    }

    return this.createSessionForUser(user, tenant, 'magic_link', metadata, now);
  }

  async loginWithPassword(
    email: string,
    password: string,
    metadata: AuthSessionMetadata,
  ): Promise<LoginResult> {
    const now = this.deps.clock.now();
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.deps.users.findByEmailForAuth(normalizedEmail);

    if (!user?.isActive || !user.passwordHash) {
      throw new UnauthorizedError('Credenciales inválidas.');
    }

    const valid = await this.deps.crypto.verifyPassword(password, user.passwordHash);
    if (!valid) {
      await this.deps.auditLogs.append({
        id: this.deps.idGenerator.newId(),
        tenantId: user.tenantId,
        actorUserId: user.id,
        action: 'AUTH_LOGIN_FAILED',
        resourceType: 'user',
        resourceId: user.id,
        metadataJson: JSON.stringify({ method: 'password' }),
        requestId: metadata.requestId ?? null,
        now,
      });
      throw new UnauthorizedError('Credenciales inválidas.');
    }

    const tenant = await this.deps.tenants.findById(user.tenantId);
    if (!tenant) {
      throw new UnauthorizedError('El espacio de trabajo no está disponible.');
    }

    return this.createSessionForUser(user, tenant, 'password', metadata, now);
  }

  async getSessionUser(rawSessionToken: string): Promise<AuthenticatedContext | null> {
    const trimmed = rawSessionToken.trim();
    if (trimmed.length < 16) return null;

    const now = this.deps.clock.now();
    const tokenHash = await this.deps.crypto.sha256Hex(trimmed);
    const session = await this.deps.sessions.findByTokenHash(tokenHash);

    if (
      !session ||
      !this.deps.crypto.constantTimeEqual(session.tokenHash, tokenHash) ||
      session.revokedAt !== null ||
      session.expiresAt <= now
    ) {
      return null;
    }

    const user = await this.deps.users.findById(session.tenantId, session.userId);
    if (!user?.isActive) return null;

    const homeTenant = await this.deps.tenants.findById(user.tenantId);
    if (!homeTenant) return null;

    let effectiveTenant = homeTenant;
    if (user.isSuperadmin === true && session.activeTenantId && session.activeTenantId !== user.tenantId) {
      const switched = await this.deps.tenants.findById(session.activeTenantId);
      if (switched) {
        effectiveTenant = switched;
      }
    }

    return { session, user, tenant: effectiveTenant };
  }

  async logout(tenantId: string, sessionId: string, actorUserId: string, requestId?: string): Promise<void> {
    const now = this.deps.clock.now();
    await this.deps.sessions.revoke(tenantId, sessionId, now);
    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId,
      actorUserId,
      action: 'AUTH_LOGOUT',
      resourceType: 'session',
      resourceId: sessionId,
      metadataJson: null,
      requestId: requestId ?? null,
      now,
    });
  }

  async listDemoUsers(): Promise<readonly DemoUserSummary[]> {
    const tenant = await this.deps.tenants.findBySlug(DEMO_TENANT.slug);
    if (!tenant) return [];
    const users = await this.deps.users.listByTenant(tenant.id);
    return users
      .filter((u) => u.isActive && u.whatsappOnly !== true)
      .map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
      }));
  }

  private async createSessionForUser(
    user: User,
    tenant: Tenant,
    method: 'magic_link' | 'password',
    metadata: AuthSessionMetadata,
    now: number,
  ): Promise<LoginResult> {
    const rawSessionToken = this.deps.crypto.generateToken();
    const sessionHash = await this.deps.crypto.sha256Hex(rawSessionToken);
    const sessionId = this.deps.idGenerator.newId();
    const safeUserAgent = metadata.userAgent ? metadata.userAgent.slice(0, 256) : null;

    const session = await this.deps.sessions.create({
      id: sessionId,
      tenantId: user.tenantId,
      userId: user.id,
      tokenHash: sessionHash,
      expiresAt: now + AUTH.sessionTtlMs,
      userAgent: safeUserAgent,
      now,
    });

    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId: user.tenantId,
      actorUserId: user.id,
      action: 'AUTH_LOGIN_SUCCESS',
      resourceType: 'session',
      resourceId: session.id,
      metadataJson: JSON.stringify({ method }),
      requestId: metadata.requestId ?? null,
      now,
    });

    return { rawSessionToken, session, user, tenant };
  }
}
