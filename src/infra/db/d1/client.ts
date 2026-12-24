import { drizzle, type DrizzleD1Database } from 'drizzle-orm/d1';

import type { DbHealthStatus, IHealthProbe } from '../../../domain/ports/repositories';
import { sqliteSchema } from './schema.sqlite';

export type D1Drizzle = DrizzleD1Database<typeof sqliteSchema>;

export function createD1Drizzle(d1: D1Database): D1Drizzle {
  return drizzle(d1, { schema: sqliteSchema });
}

/**
 * Probes real D1 connectivity (`SELECT 1`) and checks whether the initial
 * migration has been applied (presence of `tenants` in `sqlite_master`).
 * Never throws so `/api/health` degrades cleanly instead of returning 500.
 */
export class D1HealthProbe implements IHealthProbe {
  private readonly d1: D1Database | undefined;

  constructor(d1: D1Database | undefined) {
    this.d1 = d1;
  }

  async checkDatabase(): Promise<DbHealthStatus> {
    if (!this.d1) {
      return { connected: false, schemaReady: false };
    }

    try {
      const ping = await this.d1.prepare('SELECT 1 AS ok').first<{ ok: number }>();
      if (ping?.ok !== 1) {
        return { connected: false, schemaReady: false };
      }

      const table = await this.d1
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'tenants'")
        .first<{ name: string }>();

      return {
        connected: true,
        schemaReady: table?.name === 'tenants',
      };
    } catch {
      return { connected: false, schemaReady: false };
    }
  }
}
