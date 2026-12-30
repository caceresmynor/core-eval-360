import { and, desc, eq, gte, isNull } from 'drizzle-orm';

import type {
  CreateAuditLogRecord,
  CreateMagicLinkRecord,
  CreateSessionRecord,
  IAuditLogRepository,
  IMagicLinkRepository,
  ISessionRepository,
} from '../../../../domain/ports/repositories';
import type { AuditLog, MagicLinkToken, Session } from '../../../../shared/entities';
import type { D1Drizzle } from '../client';
import { auditLogs, magicLinkTokens, sessions } from '../schema.sqlite';

function toSession(row: typeof sessions.$inferSelect): Session {
  return {
    id: row.id,
    tenantId: row.tenantId,
    userId: row.userId,
    tokenHash: row.tokenHash,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    userAgent: row.userAgent,
    activeTenantId: row.activeTenantId,
    createdAt: row.createdAt,
  };
}

function toMagicLink(row: typeof magicLinkTokens.$inferSelect): MagicLinkToken {
  return {
    id: row.id,
    tenantId: row.tenantId,
    userId: row.userId,
    tokenHash: row.tokenHash,
    expiresAt: row.expiresAt,
    usedAt: row.usedAt,
    createdIpHash: row.createdIpHash,
    createdAt: row.createdAt,
  };
}

function toAuditLog(row: typeof auditLogs.$inferSelect): AuditLog {
  return {
    id: row.id,
    tenantId: row.tenantId,
    actorUserId: row.actorUserId,
    action: row.action,
    resourceType: row.resourceType,
    resourceId: row.resourceId,
    metadataJson: row.metadataJson,
    requestId: row.requestId,
    createdAt: row.createdAt,
  };
}

export class D1SessionRepository implements ISessionRepository {
  private readonly db: D1Drizzle;

  constructor(db: D1Drizzle) {
    this.db = db;
  }

  async findByTokenHash(tokenHash: string): Promise<Session | null> {
    const rows = await this.db.select().from(sessions).where(eq(sessions.tokenHash, tokenHash)).limit(1);
    return rows[0] ? toSession(rows[0]) : null;
  }

  async listByUser(tenantId: string, userId: string): Promise<readonly Session[]> {
    const rows = await this.db
      .select()
      .from(sessions)
      .where(and(eq(sessions.tenantId, tenantId), eq(sessions.userId, userId)))
      .orderBy(desc(sessions.createdAt));
    return rows.map(toSession);
  }

  async create(input: CreateSessionRecord): Promise<Session> {
    const record: typeof sessions.$inferInsert = {
      id: input.id,
      tenantId: input.tenantId,
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      revokedAt: null,
      userAgent: input.userAgent ?? null,
      activeTenantId: input.activeTenantId ?? null,
      createdAt: input.now,
    };
    const rows = await this.db.insert(sessions).values(record).returning();
    const created = rows[0];
    if (!created) throw new Error('Failed to create session');
    return toSession(created);
  }

  async updateActiveTenant(
    homeTenantId: string,
    sessionId: string,
    activeTenantId: string | null,
  ): Promise<Session | null> {
    const rows = await this.db
      .update(sessions)
      .set({ activeTenantId })
      .where(and(eq(sessions.tenantId, homeTenantId), eq(sessions.id, sessionId), isNull(sessions.revokedAt)))
      .returning();
    return rows[0] ? toSession(rows[0]) : null;
  }

  async revoke(tenantId: string, id: string, revokedAt: number): Promise<boolean> {
    const rows = await this.db
      .update(sessions)
      .set({ revokedAt })
      .where(and(eq(sessions.tenantId, tenantId), eq(sessions.id, id), isNull(sessions.revokedAt)))
      .returning({ id: sessions.id });
    return rows.length > 0;
  }

  async revokeAllForUser(tenantId: string, userId: string, revokedAt: number): Promise<number> {
    const rows = await this.db
      .update(sessions)
      .set({ revokedAt })
      .where(and(eq(sessions.tenantId, tenantId), eq(sessions.userId, userId), isNull(sessions.revokedAt)))
      .returning({ id: sessions.id });
    return rows.length;
  }
}

export class D1MagicLinkRepository implements IMagicLinkRepository {
  private readonly db: D1Drizzle;

  constructor(db: D1Drizzle) {
    this.db = db;
  }

  async findByTokenHash(tokenHash: string): Promise<MagicLinkToken | null> {
    const rows = await this.db
      .select()
      .from(magicLinkTokens)
      .where(eq(magicLinkTokens.tokenHash, tokenHash))
      .limit(1);
    return rows[0] ? toMagicLink(rows[0]) : null;
  }

  async countRecentByUser(tenantId: string, userId: string, sinceMs: number): Promise<number> {
    const rows = await this.db
      .select({ id: magicLinkTokens.id })
      .from(magicLinkTokens)
      .where(
        and(
          eq(magicLinkTokens.tenantId, tenantId),
          eq(magicLinkTokens.userId, userId),
          gte(magicLinkTokens.createdAt, sinceMs),
        ),
      );
    return rows.length;
  }

  async countRecentByIpHash(ipHash: string, sinceMs: number): Promise<number> {
    const rows = await this.db
      .select({ id: magicLinkTokens.id })
      .from(magicLinkTokens)
      .where(and(eq(magicLinkTokens.createdIpHash, ipHash), gte(magicLinkTokens.createdAt, sinceMs)));
    return rows.length;
  }

  async create(input: CreateMagicLinkRecord): Promise<MagicLinkToken> {
    const record: typeof magicLinkTokens.$inferInsert = {
      id: input.id,
      tenantId: input.tenantId,
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      usedAt: null,
      createdIpHash: input.createdIpHash ?? null,
      createdAt: input.now,
    };
    const rows = await this.db.insert(magicLinkTokens).values(record).returning();
    const created = rows[0];
    if (!created) throw new Error('Failed to create magic link token');
    return toMagicLink(created);
  }

  async markUsed(tenantId: string, id: string, usedAt: number): Promise<boolean> {
    const rows = await this.db
      .update(magicLinkTokens)
      .set({ usedAt })
      .where(
        and(
          eq(magicLinkTokens.tenantId, tenantId),
          eq(magicLinkTokens.id, id),
          isNull(magicLinkTokens.usedAt),
        ),
      )
      .returning({ id: magicLinkTokens.id });
    return rows.length > 0;
  }
}

export class D1AuditLogRepository implements IAuditLogRepository {
  private readonly db: D1Drizzle;

  constructor(db: D1Drizzle) {
    this.db = db;
  }

  async append(input: CreateAuditLogRecord): Promise<AuditLog> {
    const record: typeof auditLogs.$inferInsert = {
      id: input.id,
      tenantId: input.tenantId,
      actorUserId: input.actorUserId ?? null,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId ?? null,
      metadataJson: input.metadataJson ?? null,
      requestId: input.requestId ?? null,
      createdAt: input.now,
    };
    const rows = await this.db.insert(auditLogs).values(record).returning();
    const created = rows[0];
    if (!created) throw new Error('Failed to append audit log');
    return toAuditLog(created);
  }

  async listByTenant(tenantId: string, limit = 100): Promise<readonly AuditLog[]> {
    const safeLimit = Math.max(1, Math.min(limit, 500));
    const rows = await this.db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.tenantId, tenantId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(safeLimit);
    return rows.map(toAuditLog);
  }
}
