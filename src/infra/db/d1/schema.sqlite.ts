import { sql } from 'drizzle-orm';
import { check, index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

/**
 * Portable relational schema for SQLite / Cloudflare D1 (portable to PostgreSQL).
 *
 * Portability rules (docs/CONTEXT.md §5):
 * - IDs are application-generated UUID v4 TEXT values (never AUTOINCREMENT).
 * - Timestamps are Unix epoch milliseconds stored as INTEGER (BIGINT in PostgreSQL).
 * - Enums are TEXT columns constrained by SQL CHECK + Zod at API boundaries.
 * - Booleans are INTEGER 0/1 (mapped to boolean in the repository adapter).
 * - Every operational and security table carries `tenant_id` with composite indexes.
 */

export const tenants = sqliteTable(
  'tenants',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    brandingJson: text('branding_json'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [uniqueIndex('tenants_slug_uq').on(t.slug)],
);

export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    name: text('name').notNull(),
    phone: text('phone'),
    role: text('role').notNull(),
    passwordHash: text('password_hash'),
    isActive: integer('is_active').notNull().default(1),
    isSuperadmin: integer('is_superadmin').notNull().default(0),
    whatsappOnly: integer('whatsapp_only').notNull().default(0),
    department: text('department'),
    position: text('position'),
    employeeCode: text('employee_code'),
    gender: text('gender'),
    hireDate: text('hire_date'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [
    uniqueIndex('users_email_uq').on(t.email),
    index('users_tenant_id_idx').on(t.tenantId),
    index('users_tenant_email_idx').on(t.tenantId, t.email),
    index('users_tenant_role_idx').on(t.tenantId, t.role),
    index('users_tenant_department_idx').on(t.tenantId, t.department),
    check('users_role_chk', sql`${t.role} IN ('ADMIN', 'MANAGER', 'EMPLOYEE')`),
    check('users_is_active_chk', sql`${t.isActive} IN (0, 1)`),
    check('users_email_lower_chk', sql`${t.email} = lower(${t.email})`),
  ],
);

export const projects = sqliteTable(
  'projects',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    status: text('status').notNull().default('ACTIVE'),
    weightsJson: text('weights_json'),
    scaleLabelsJson: text('scale_labels_json'),
    benchmarkGroup: text('benchmark_group'),
    startsAt: integer('starts_at'),
    endsAt: integer('ends_at'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [
    uniqueIndex('projects_tenant_name_uq').on(t.tenantId, t.name),
    index('projects_tenant_status_idx').on(t.tenantId, t.status),
    index('projects_benchmark_group_idx').on(t.benchmarkGroup),
    check('projects_status_chk', sql`${t.status} IN ('DRAFT', 'ACTIVE', 'CLOSED')`),
  ],
);

export const competencies = sqliteTable(
  'competencies',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    projectId: text('project_id').references(() => projects.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    displayOrder: integer('display_order').notNull().default(0),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [
    uniqueIndex('competencies_tenant_project_name_uq').on(t.tenantId, t.projectId, t.name),
    index('competencies_tenant_order_idx').on(t.tenantId, t.displayOrder),
    index('competencies_tenant_project_idx').on(t.tenantId, t.projectId, t.displayOrder),
  ],
);

export const behaviors = sqliteTable(
  'behaviors',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    competencyId: text('competency_id')
      .notNull()
      .references(() => competencies.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [index('behaviors_tenant_competency_idx').on(t.tenantId, t.competencyId, t.sortOrder)],
);

export const questions = sqliteTable(
  'questions',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    competencyId: text('competency_id')
      .notNull()
      .references(() => competencies.id, { onDelete: 'cascade' }),
    behaviorId: text('behavior_id').references(() => behaviors.id, { onDelete: 'set null' }),
    prompt: text('prompt').notNull(),
    type: text('type').notNull(),
    scaleMin: integer('scale_min').notNull().default(1),
    scaleMax: integer('scale_max').notNull().default(7),
    targetScore: real('target_score'),
    isRequired: integer('is_required').notNull().default(1),
    displayOrder: integer('display_order').notNull().default(0),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [
    index('questions_tenant_competency_idx').on(t.tenantId, t.competencyId, t.displayOrder),
    uniqueIndex('questions_tenant_comp_prompt_uq').on(t.tenantId, t.competencyId, t.prompt),
    check('questions_type_chk', sql`${t.type} IN ('RATING', 'OPEN')`),
    check('questions_scale_chk', sql`${t.scaleMin} >= 1 AND ${t.scaleMax} >= ${t.scaleMin}`),
    check('questions_is_required_chk', sql`${t.isRequired} IN (0, 1)`),
  ],
);

export const assignments = sqliteTable(
  'assignments',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    evaluatorId: text('evaluator_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    evaluateeId: text('evaluatee_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    relationship: text('relationship').notNull().default('PEER'),
    status: text('status').notNull().default('PENDING'),
    completedAt: integer('completed_at'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [
    uniqueIndex('assignments_eval_pair_project_uq').on(t.evaluatorId, t.evaluateeId, t.projectId),
    index('assignments_tenant_project_idx').on(t.tenantId, t.projectId),
    index('assignments_tenant_evaluator_idx').on(t.tenantId, t.evaluatorId, t.status),
    index('assignments_tenant_evaluatee_idx').on(t.tenantId, t.evaluateeId),
    check(
      'assignments_self_eval_chk',
      sql`(${t.relationship} = 'SELF' AND ${t.evaluatorId} = ${t.evaluateeId}) OR (${t.relationship} != 'SELF' AND ${t.evaluatorId} != ${t.evaluateeId})`,
    ),
    check(
      'assignments_relationship_chk',
      sql`${t.relationship} IN ('SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT', 'OTHER')`,
    ),
    check('assignments_status_chk', sql`${t.status} IN ('PENDING', 'COMPLETED')`),
  ],
);

export const answers = sqliteTable(
  'answers',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    assignmentId: text('assignment_id')
      .notNull()
      .references(() => assignments.id, { onDelete: 'cascade' }),
    questionId: text('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    ratingValue: integer('rating_value'),
    textValue: text('text_value'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [
    uniqueIndex('answers_assignment_question_uq').on(t.assignmentId, t.questionId),
    index('answers_tenant_assignment_idx').on(t.tenantId, t.assignmentId),
    index('answers_tenant_question_idx').on(t.tenantId, t.questionId),
    check(
      'answers_rating_range_chk',
      sql`${t.ratingValue} IS NULL OR (${t.ratingValue} >= 1 AND ${t.ratingValue} <= 7)`,
    ),
  ],
);

export const magicLinkTokens = sqliteTable(
  'magic_link_tokens',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: integer('expires_at').notNull(),
    usedAt: integer('used_at'),
    createdIpHash: text('created_ip_hash'),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('magic_link_tokens_hash_uq').on(t.tokenHash),
    index('magic_link_tokens_tenant_user_idx').on(t.tenantId, t.userId),
    index('magic_link_tokens_tenant_expires_idx').on(t.tenantId, t.expiresAt),
  ],
);

export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: integer('expires_at').notNull(),
    revokedAt: integer('revoked_at'),
    userAgent: text('user_agent'),
    activeTenantId: text('active_tenant_id').references(() => tenants.id, { onDelete: 'set null' }),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('sessions_hash_uq').on(t.tokenHash),
    index('sessions_tenant_user_idx').on(t.tenantId, t.userId),
    index('sessions_tenant_expires_idx').on(t.tenantId, t.expiresAt),
  ],
);

export const auditLogs = sqliteTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').references(() => tenants.id, { onDelete: 'set null' }),
    actorUserId: text('actor_user_id'),
    action: text('action').notNull(),
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id'),
    metadataJson: text('metadata_json'),
    requestId: text('request_id'),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    index('audit_logs_tenant_created_idx').on(t.tenantId, t.createdAt),
    index('audit_logs_tenant_action_idx').on(t.tenantId, t.action),
    index('audit_logs_request_id_idx').on(t.requestId),
  ],
);

export const sqliteSchema = {
  tenants,
  users,
  competencies,
  behaviors,
  questions,
  projects,
  assignments,
  answers,
  magicLinkTokens,
  sessions,
  auditLogs,
};
