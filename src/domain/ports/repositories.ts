import type {
  Answer,
  Assignment,
  AuditLog,
  Behavior,
  Competency,
  MagicLinkToken,
  Project,
  Question,
  Session,
  Tenant,
  User,
} from '../../shared/entities';
import type {
  AssignmentRelationship,
  AssignmentStatus,
  ProjectStatus,
  QuestionType,
  UserRole,
} from '../../shared/types';

/**
 * Pure hexagonal repository ports (zero infrastructure imports).
 *
 * Zero-Trust Multi-Tenant rule (AGENTS.md §3):
 * Every business repository method requires an explicit `tenantId` parameter
 * that implementations MUST enforce in the SQL `WHERE` clause.
 */

export interface CreateTenantRecord {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly brandingJson?: string | null;
  readonly now: number;
}

export interface ITenantRepository {
  findById(id: string): Promise<Tenant | null>;
  findBySlug(slug: string): Promise<Tenant | null>;
  /** Lists all client organizations (strictly reserved for SuperAdmin consultancy mode). */
  listAll(): Promise<readonly Tenant[]>;
  create(input: CreateTenantRecord): Promise<Tenant>;
  updateBranding(id: string, brandingJson: string | null, now: number): Promise<Tenant | null>;
  updateNameAndBranding(
    id: string,
    name: string,
    brandingJson: string | null,
    now: number,
  ): Promise<Tenant | null>;
  /** Deletes a tenant and all of its dependent rows in reverse FK order. */
  deleteBySlugCascade(slug: string): Promise<boolean>;
}

export interface CreateUserRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly email: string;
  readonly name: string;
  readonly phone?: string | null;
  readonly role: UserRole;
  readonly passwordHash?: string | null;
  readonly isActive?: boolean;
  readonly isSuperadmin?: boolean;
  readonly whatsappOnly?: boolean;
  readonly department?: string | null;
  readonly position?: string | null;
  readonly employeeCode?: string | null;
  readonly gender?: string | null;
  readonly hireDate?: string | null;
  readonly now: number;
}

export interface UpdateUserProfileRecord {
  readonly phone?: string | null;
  readonly whatsappOnly?: boolean;
  readonly department?: string | null;
  readonly position?: string | null;
  readonly employeeCode?: string | null;
  readonly gender?: string | null;
  readonly hireDate?: string | null;
  readonly now: number;
}

export interface IUserRepository {
  findById(tenantId: string, id: string): Promise<User | null>;
  findByEmail(tenantId: string, email: string): Promise<User | null>;
  /** Unauthenticated login lookup (email is globally unique). Never use for business authorization. */
  findByEmailForAuth(email: string): Promise<User | null>;
  findByIds(tenantId: string, ids: readonly string[]): Promise<readonly User[]>;
  listByTenant(tenantId: string): Promise<readonly User[]>;
  create(input: CreateUserRecord): Promise<User>;
  updateRole(tenantId: string, id: string, role: UserRole, now: number): Promise<User | null>;
  updatePhone(tenantId: string, id: string, phone: string | null, now: number): Promise<User | null>;
  updateProfile(tenantId: string, id: string, input: UpdateUserProfileRecord): Promise<User | null>;
  setSuperadmin(tenantId: string, id: string, isSuperadmin: boolean, now: number): Promise<User | null>;
  deactivate(tenantId: string, id: string, now: number): Promise<boolean>;
}

export interface CreateCompetencyRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId?: string | null;
  readonly name: string;
  readonly description?: string | null;
  readonly displayOrder?: number;
  readonly now: number;
}

export interface UpdateCompetencyRecord {
  readonly name?: string;
  readonly description?: string | null;
  readonly displayOrder?: number;
  readonly now: number;
}

export interface ICompetencyRepository {
  findById(tenantId: string, id: string): Promise<Competency | null>;
  findByName(tenantId: string, name: string, projectId?: string | null): Promise<Competency | null>;
  listByTenant(tenantId: string): Promise<readonly Competency[]>;
  /** Returns project-scoped competencies if the project owns any, otherwise legacy shared (`project_id IS NULL`) competencies. */
  listForProject(tenantId: string, projectId: string): Promise<readonly Competency[]>;
  /** Returns strictly competencies with `project_id = projectId`. */
  listStrictlyByProject(tenantId: string, projectId: string): Promise<readonly Competency[]>;
  create(input: CreateCompetencyRecord): Promise<Competency>;
  update(tenantId: string, id: string, input: UpdateCompetencyRecord): Promise<Competency | null>;
  delete(tenantId: string, id: string): Promise<boolean>;
}

export interface CreateBehaviorRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly competencyId: string;
  readonly name: string;
  readonly description?: string | null;
  readonly sortOrder?: number;
  readonly now: number;
}

export interface UpdateBehaviorRecord {
  readonly name?: string;
  readonly description?: string | null;
  readonly sortOrder?: number;
  readonly now: number;
}

export interface IBehaviorRepository {
  findById(tenantId: string, id: string): Promise<Behavior | null>;
  findByName(tenantId: string, competencyId: string, name: string): Promise<Behavior | null>;
  listByTenant(tenantId: string): Promise<readonly Behavior[]>;
  listByCompetency(tenantId: string, competencyId: string): Promise<readonly Behavior[]>;
  listByCompetencyIds(tenantId: string, competencyIds: readonly string[]): Promise<readonly Behavior[]>;
  create(input: CreateBehaviorRecord): Promise<Behavior>;
  update(tenantId: string, id: string, input: UpdateBehaviorRecord): Promise<Behavior | null>;
  delete(tenantId: string, id: string): Promise<boolean>;
}

export interface CreateQuestionRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly competencyId: string;
  readonly behaviorId?: string | null;
  readonly prompt: string;
  readonly type: QuestionType;
  readonly scaleMin?: number;
  readonly scaleMax?: number;
  readonly targetScore?: number | null;
  readonly isRequired?: boolean;
  readonly displayOrder?: number;
  readonly now: number;
}

export interface UpdateQuestionRecord {
  readonly behaviorId?: string | null;
  readonly prompt?: string;
  readonly type?: QuestionType;
  readonly scaleMin?: number;
  readonly scaleMax?: number;
  readonly targetScore?: number | null;
  readonly isRequired?: boolean;
  readonly displayOrder?: number;
  readonly now: number;
}

export interface IQuestionRepository {
  findById(tenantId: string, id: string): Promise<Question | null>;
  findByPrompt(tenantId: string, competencyId: string, prompt: string): Promise<Question | null>;
  listByTenant(tenantId: string): Promise<readonly Question[]>;
  listByCompetency(tenantId: string, competencyId: string): Promise<readonly Question[]>;
  listByCompetencyIds(tenantId: string, competencyIds: readonly string[]): Promise<readonly Question[]>;
  listByBehavior(tenantId: string, behaviorId: string): Promise<readonly Question[]>;
  clearBehaviorId(tenantId: string, behaviorId: string, now: number): Promise<number>;
  create(input: CreateQuestionRecord): Promise<Question>;
  update(tenantId: string, id: string, input: UpdateQuestionRecord): Promise<Question | null>;
  delete(tenantId: string, id: string): Promise<boolean>;
}

export interface CreateProjectRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly name: string;
  readonly description?: string | null;
  readonly status?: ProjectStatus;
  readonly weightsJson?: string | null;
  readonly scaleLabelsJson?: string | null;
  readonly benchmarkGroup?: string | null;
  readonly startsAt?: number | null;
  readonly endsAt?: number | null;
  readonly now: number;
}

export interface UpdateProjectRecord {
  readonly name?: string;
  readonly description?: string | null;
  readonly status?: ProjectStatus;
  readonly weightsJson?: string | null;
  readonly scaleLabelsJson?: string | null;
  readonly benchmarkGroup?: string | null;
  readonly now: number;
}

export interface IProjectRepository {
  findById(tenantId: string, id: string): Promise<Project | null>;
  findByName(tenantId: string, name: string): Promise<Project | null>;
  listByTenant(tenantId: string): Promise<readonly Project[]>;
  create(input: CreateProjectRecord): Promise<Project>;
  update(tenantId: string, id: string, input: UpdateProjectRecord): Promise<Project | null>;
  updateStatus(tenantId: string, id: string, status: ProjectStatus, now: number): Promise<Project | null>;
  delete(tenantId: string, id: string): Promise<boolean>;
}

export interface CreateAssignmentRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly evaluatorId: string;
  readonly evaluateeId: string;
  readonly relationship?: AssignmentRelationship;
  readonly status?: AssignmentStatus;
  readonly now: number;
}

export interface IAssignmentRepository {
  findById(tenantId: string, id: string): Promise<Assignment | null>;
  findByNaturalKey(
    tenantId: string,
    projectId: string,
    evaluatorId: string,
    evaluateeId: string,
  ): Promise<Assignment | null>;
  listByTenant(tenantId: string): Promise<readonly Assignment[]>;
  listByProject(tenantId: string, projectId: string): Promise<readonly Assignment[]>;
  listByEvaluator(tenantId: string, evaluatorId: string): Promise<readonly Assignment[]>;
  create(input: CreateAssignmentRecord): Promise<Assignment>;
  markCompleted(tenantId: string, id: string, completedAt: number): Promise<Assignment | null>;
  delete(tenantId: string, id: string): Promise<boolean>;
}

export interface UpsertAnswerRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly assignmentId: string;
  readonly questionId: string;
  readonly ratingValue?: number | null;
  readonly textValue?: string | null;
  readonly now: number;
}

export interface IAnswerRepository {
  findById(tenantId: string, id: string): Promise<Answer | null>;
  listByAssignment(tenantId: string, assignmentId: string): Promise<readonly Answer[]>;
  listByAssignmentIds(tenantId: string, assignmentIds: readonly string[]): Promise<readonly Answer[]>;
  countByQuestionIds(tenantId: string, questionIds: readonly string[]): Promise<ReadonlyMap<string, number>>;
  upsert(input: UpsertAnswerRecord): Promise<Answer>;
  deleteByAssignment(tenantId: string, assignmentId: string): Promise<number>;
}

export interface CreateSessionRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly userId: string;
  readonly tokenHash: string;
  readonly expiresAt: number;
  readonly userAgent?: string | null;
  readonly activeTenantId?: string | null;
  readonly now: number;
}

export interface ISessionRepository {
  findByTokenHash(tokenHash: string): Promise<Session | null>;
  listByUser(tenantId: string, userId: string): Promise<readonly Session[]>;
  create(input: CreateSessionRecord): Promise<Session>;
  updateActiveTenant(
    homeTenantId: string,
    sessionId: string,
    activeTenantId: string | null,
  ): Promise<Session | null>;
  revoke(tenantId: string, id: string, revokedAt: number): Promise<boolean>;
  revokeAllForUser(tenantId: string, userId: string, revokedAt: number): Promise<number>;
}

export interface CreateMagicLinkRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly userId: string;
  readonly tokenHash: string;
  readonly expiresAt: number;
  readonly createdIpHash?: string | null;
  readonly now: number;
}

export interface IMagicLinkRepository {
  findByTokenHash(tokenHash: string): Promise<MagicLinkToken | null>;
  countRecentByUser(tenantId: string, userId: string, sinceMs: number): Promise<number>;
  countRecentByIpHash(ipHash: string, sinceMs: number): Promise<number>;
  create(input: CreateMagicLinkRecord): Promise<MagicLinkToken>;
  markUsed(tenantId: string, id: string, usedAt: number): Promise<boolean>;
}

export interface CreateAuditLogRecord {
  readonly id: string;
  readonly tenantId: string | null;
  readonly actorUserId?: string | null;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId?: string | null;
  readonly metadataJson?: string | null;
  readonly requestId?: string | null;
  readonly now: number;
}

export interface IAuditLogRepository {
  append(input: CreateAuditLogRecord): Promise<AuditLog>;
  listByTenant(tenantId: string, limit?: number): Promise<readonly AuditLog[]>;
}

/**
 * Anonymous numeric sample for cross-project historical benchmarking (CONSULT-01).
 * Contains ZERO PII, ZERO tenant identifiers/names, and ZERO raw open-text answers.
 */
export interface HistoricalCompetencySample {
  readonly projectKey: string;
  readonly evaluateeKey: string;
  readonly normalizedCompetencyName: string;
  readonly meanScore: number;
}

/**
 * Dedicated read-only port for anonymous historical benchmark aggregates.
 * Strictly excludes `SELF` assignments and returns only aggregated numeric scores.
 */
export interface IBenchmarkRepository {
  listSamplesByBenchmarkGroup(benchmarkGroup: string): Promise<readonly HistoricalCompetencySample[]>;
}

export interface DbHealthStatus {
  readonly connected: boolean;
  readonly schemaReady: boolean;
}

/** Port for checking database connectivity and migration readiness. */
export interface IHealthProbe {
  checkDatabase(): Promise<DbHealthStatus>;
}
