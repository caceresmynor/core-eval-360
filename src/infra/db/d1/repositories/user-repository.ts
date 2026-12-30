import { and, asc, eq, inArray } from 'drizzle-orm';

import type {
  CreateUserRecord,
  IUserRepository,
  UpdateUserProfileRecord,
} from '../../../../domain/ports/repositories';
import type { User } from '../../../../shared/entities';
import type { UserRole } from '../../../../shared/types';
import type { D1Drizzle } from '../client';
import { users } from '../schema.sqlite';

function toUser(row: typeof users.$inferSelect): User {
  return {
    id: row.id,
    tenantId: row.tenantId,
    email: row.email,
    name: row.name,
    phone: row.phone,
    role: row.role as UserRole,
    passwordHash: row.passwordHash,
    isActive: row.isActive === 1,
    isSuperadmin: row.isSuperadmin === 1,
    whatsappOnly: row.whatsappOnly === 1,
    department: row.department,
    position: row.position,
    employeeCode: row.employeeCode,
    gender: row.gender,
    hireDate: row.hireDate,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class D1UserRepository implements IUserRepository {
  private readonly db: D1Drizzle;

  constructor(db: D1Drizzle) {
    this.db = db;
  }

  async findById(tenantId: string, id: string): Promise<User | null> {
    const rows = await this.db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, tenantId), eq(users.id, id)))
      .limit(1);
    return rows[0] ? toUser(rows[0]) : null;
  }

  async findByEmail(tenantId: string, email: string): Promise<User | null> {
    const normalized = email.trim().toLowerCase();
    const rows = await this.db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, tenantId), eq(users.email, normalized)))
      .limit(1);
    return rows[0] ? toUser(rows[0]) : null;
  }

  async findByEmailForAuth(email: string): Promise<User | null> {
    const normalized = email.trim().toLowerCase();
    const rows = await this.db.select().from(users).where(eq(users.email, normalized)).limit(1);
    return rows[0] ? toUser(rows[0]) : null;
  }

  async findByIds(tenantId: string, ids: readonly string[]): Promise<readonly User[]> {
    if (ids.length === 0) return [];
    const uniqueIds = [...new Set(ids)];
    const rows = await this.db
      .select()
      .from(users)
      .where(and(eq(users.tenantId, tenantId), inArray(users.id, uniqueIds)));
    return rows.map(toUser);
  }

  async listByTenant(tenantId: string): Promise<readonly User[]> {
    const rows = await this.db
      .select()
      .from(users)
      .where(eq(users.tenantId, tenantId))
      .orderBy(asc(users.name));
    return rows.map(toUser);
  }

  async create(input: CreateUserRecord): Promise<User> {
    const record: typeof users.$inferInsert = {
      id: input.id,
      tenantId: input.tenantId,
      email: input.email.trim().toLowerCase(),
      name: input.name.trim(),
      phone: input.phone ?? null,
      role: input.role,
      passwordHash: input.passwordHash ?? null,
      isActive: input.isActive === false ? 0 : 1,
      isSuperadmin: input.isSuperadmin === true ? 1 : 0,
      whatsappOnly: input.whatsappOnly === true ? 1 : 0,
      department: input.department ?? null,
      position: input.position ?? null,
      employeeCode: input.employeeCode ?? null,
      gender: input.gender ?? null,
      hireDate: input.hireDate ?? null,
      createdAt: input.now,
      updatedAt: input.now,
    };
    const rows = await this.db.insert(users).values(record).returning();
    const created = rows[0];
    if (!created) throw new Error('Failed to create user');
    return toUser(created);
  }

  async updateRole(tenantId: string, id: string, role: UserRole, now: number): Promise<User | null> {
    const rows = await this.db
      .update(users)
      .set({ role, updatedAt: now })
      .where(and(eq(users.tenantId, tenantId), eq(users.id, id)))
      .returning();
    return rows[0] ? toUser(rows[0]) : null;
  }

  async updatePhone(tenantId: string, id: string, phone: string | null, now: number): Promise<User | null> {
    const rows = await this.db
      .update(users)
      .set({ phone, updatedAt: now })
      .where(and(eq(users.tenantId, tenantId), eq(users.id, id)))
      .returning();
    return rows[0] ? toUser(rows[0]) : null;
  }

  async updateProfile(tenantId: string, id: string, input: UpdateUserProfileRecord): Promise<User | null> {
    const patch: Partial<typeof users.$inferInsert> = {
      updatedAt: input.now,
    };
    if (input.phone !== undefined) patch.phone = input.phone;
    if (input.whatsappOnly !== undefined) patch.whatsappOnly = input.whatsappOnly ? 1 : 0;
    if (input.department !== undefined) patch.department = input.department;
    if (input.position !== undefined) patch.position = input.position;
    if (input.employeeCode !== undefined) patch.employeeCode = input.employeeCode;
    if (input.gender !== undefined) patch.gender = input.gender;
    if (input.hireDate !== undefined) patch.hireDate = input.hireDate;

    const rows = await this.db
      .update(users)
      .set(patch)
      .where(and(eq(users.tenantId, tenantId), eq(users.id, id)))
      .returning();
    return rows[0] ? toUser(rows[0]) : null;
  }

  async setSuperadmin(
    tenantId: string,
    id: string,
    isSuperadmin: boolean,
    now: number,
  ): Promise<User | null> {
    const rows = await this.db
      .update(users)
      .set({ isSuperadmin: isSuperadmin ? 1 : 0, updatedAt: now })
      .where(and(eq(users.tenantId, tenantId), eq(users.id, id)))
      .returning();
    return rows[0] ? toUser(rows[0]) : null;
  }

  async deactivate(tenantId: string, id: string, now: number): Promise<boolean> {
    const rows = await this.db
      .update(users)
      .set({ isActive: 0, updatedAt: now })
      .where(and(eq(users.tenantId, tenantId), eq(users.id, id)))
      .returning({ id: users.id });
    return rows.length > 0;
  }
}
