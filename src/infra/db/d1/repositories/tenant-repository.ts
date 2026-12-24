import { eq } from 'drizzle-orm';

import type { CreateTenantRecord, ITenantRepository } from '../../../../domain/ports/repositories';
import type { Tenant } from '../../../../shared/entities';
import type { D1Drizzle } from '../client';
import { tenants } from '../schema.sqlite';

function toTenant(row: typeof tenants.$inferSelect): Tenant {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    brandingJson: row.brandingJson,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class D1TenantRepository implements ITenantRepository {
  private readonly db: D1Drizzle;

  constructor(db: D1Drizzle) {
    this.db = db;
  }

  async findById(id: string): Promise<Tenant | null> {
    const rows = await this.db.select().from(tenants).where(eq(tenants.id, id)).limit(1);
    return rows[0] ? toTenant(rows[0]) : null;
  }

  async findBySlug(slug: string): Promise<Tenant | null> {
    const normalized = slug.trim().toLowerCase();
    const rows = await this.db.select().from(tenants).where(eq(tenants.slug, normalized)).limit(1);
    return rows[0] ? toTenant(rows[0]) : null;
  }

  async create(input: CreateTenantRecord): Promise<Tenant> {
    const record: typeof tenants.$inferInsert = {
      id: input.id,
      name: input.name.trim(),
      slug: input.slug.trim().toLowerCase(),
      brandingJson: input.brandingJson ?? null,
      createdAt: input.now,
      updatedAt: input.now,
    };
    const rows = await this.db.insert(tenants).values(record).returning();
    const created = rows[0];
    if (!created) throw new Error('Failed to create tenant');
    return toTenant(created);
  }

  async updateBranding(id: string, brandingJson: string | null, now: number): Promise<Tenant | null> {
    const rows = await this.db
      .update(tenants)
      .set({ brandingJson, updatedAt: now })
      .where(eq(tenants.id, id))
      .returning();
    return rows[0] ? toTenant(rows[0]) : null;
  }
}
