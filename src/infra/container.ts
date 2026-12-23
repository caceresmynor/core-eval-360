import type { IClock } from '../domain/ports/clock';
import type { IIdGenerator } from '../domain/ports/id-generator';
import type {
  IAnswerRepository,
  IAssignmentRepository,
  IAuditLogRepository,
  ICompetencyRepository,
  IHealthProbe,
  IMagicLinkRepository,
  IProjectRepository,
  IQuestionRepository,
  ISessionRepository,
  ITenantRepository,
  IUserRepository,
} from '../domain/ports/repositories';
import { SeedService } from '../domain/services/seed-service';
import type { AppConfig } from './config';
import { createD1Drizzle, D1HealthProbe } from './db/d1/client';
import {
  D1AnswerRepository,
  D1AssignmentRepository,
  D1AuditLogRepository,
  D1CompetencyRepository,
  D1MagicLinkRepository,
  D1ProjectRepository,
  D1QuestionRepository,
  D1SessionRepository,
  D1TenantRepository,
  D1UserRepository,
} from './db/d1/repositories';
import { cryptoIdGenerator, systemClock } from './system/system';

export interface Repositories {
  readonly tenants: ITenantRepository;
  readonly users: IUserRepository;
  readonly competencies: ICompetencyRepository;
  readonly questions: IQuestionRepository;
  readonly projects: IProjectRepository;
  readonly assignments: IAssignmentRepository;
  readonly answers: IAnswerRepository;
  readonly sessions: ISessionRepository;
  readonly magicLinks: IMagicLinkRepository;
  readonly auditLogs: IAuditLogRepository;
}

export interface PersistenceContainer {
  readonly repositories: Repositories;
  readonly seedService: SeedService;
}

export interface ContainerOptions {
  readonly clock?: IClock;
  readonly idGenerator?: IIdGenerator;
}

export interface AppContainer {
  readonly healthProbe: IHealthProbe;
  readonly persistence: PersistenceContainer | null;
}

/**
 * Infrastructure Composition Root.
 * Wires Cloudflare D1 + Drizzle adapters into domain ports.
 * Migrating to PostgreSQL on Node.js 22 only replaces this factory.
 */
export function createContainer(config: AppConfig, options: ContainerOptions = {}): AppContainer {
  const clock = options.clock ?? systemClock;
  const idGenerator = options.idGenerator ?? cryptoIdGenerator;
  const healthProbe = new D1HealthProbe(config.db);

  if (!config.db) {
    return { healthProbe, persistence: null };
  }

  const db = createD1Drizzle(config.db);
  const repositories: Repositories = {
    tenants: new D1TenantRepository(db),
    users: new D1UserRepository(db),
    competencies: new D1CompetencyRepository(db),
    questions: new D1QuestionRepository(db),
    projects: new D1ProjectRepository(db),
    assignments: new D1AssignmentRepository(db),
    answers: new D1AnswerRepository(db),
    sessions: new D1SessionRepository(db),
    magicLinks: new D1MagicLinkRepository(db),
    auditLogs: new D1AuditLogRepository(db),
  };

  const seedService = new SeedService({
    tenants: repositories.tenants,
    users: repositories.users,
    competencies: repositories.competencies,
    questions: repositories.questions,
    projects: repositories.projects,
    assignments: repositories.assignments,
    clock,
    idGenerator,
  });

  return {
    healthProbe,
    persistence: { repositories, seedService },
  };
}
