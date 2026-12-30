import type { IClock } from '../domain/ports/clock';
import type { ICryptoService } from '../domain/ports/crypto';
import type { IIdGenerator } from '../domain/ports/id-generator';
import type { IMailer } from '../domain/ports/mailer';
import type {
  IAnswerRepository,
  IAssignmentRepository,
  IAuditLogRepository,
  IBehaviorRepository,
  IBenchmarkRepository,
  ICompetencyRepository,
  IHealthProbe,
  IMagicLinkRepository,
  IProjectRepository,
  IQuestionRepository,
  ISessionRepository,
  ITenantRepository,
  IUserRepository,
} from '../domain/ports/repositories';
import type { ISpreadsheetReader, ISpreadsheetWriter } from '../domain/ports/spreadsheet';
import { AdminProjectService } from '../domain/services/admin-project-service';
import { AuthService } from '../domain/services/auth-service';
import { BrandingService } from '../domain/services/branding-service';
import { ConsultancyService } from '../domain/services/consultancy-service';
import { EvaluationService } from '../domain/services/evaluation-service';
import { ExportService } from '../domain/services/export-service';
import { ImportService } from '../domain/services/import-service';
import { QuestionnaireService } from '../domain/services/questionnaire-service';
import { ReportService } from '../domain/services/report-service';
import { SeedService } from '../domain/services/seed-service';
import type { AppConfig } from './config';
import { createD1Drizzle, D1HealthProbe } from './db/d1/client';
import {
  D1AnswerRepository,
  D1AssignmentRepository,
  D1AuditLogRepository,
  D1BehaviorRepository,
  D1BenchmarkRepository,
  D1CompetencyRepository,
  D1MagicLinkRepository,
  D1ProjectRepository,
  D1QuestionRepository,
  D1SessionRepository,
  D1TenantRepository,
  D1UserRepository,
} from './db/d1/repositories';
import { ExcelSpreadsheetReader, ExcelSpreadsheetWriter } from './excel/excel-adapter';
import { DemoPreviewMailer } from './mail/demo-preview-mailer';
import { ResendMailer } from './mail/resend-mailer';
import { WebCryptoService } from './security/crypto';
import { cryptoIdGenerator, systemClock } from './system/system';

export interface Repositories {
  readonly tenants: ITenantRepository;
  readonly users: IUserRepository;
  readonly competencies: ICompetencyRepository;
  readonly behaviors: IBehaviorRepository;
  readonly questions: IQuestionRepository;
  readonly projects: IProjectRepository;
  readonly assignments: IAssignmentRepository;
  readonly answers: IAnswerRepository;
  readonly sessions: ISessionRepository;
  readonly magicLinks: IMagicLinkRepository;
  readonly auditLogs: IAuditLogRepository;
  readonly benchmarks: IBenchmarkRepository;
}

export interface PersistenceContainer {
  readonly repositories: Repositories;
  readonly seedService: SeedService;
  readonly authService: AuthService;
  readonly evaluationService: EvaluationService;
  readonly adminProjectService: AdminProjectService;
  readonly questionnaireService: QuestionnaireService;
  readonly brandingService: BrandingService;
  readonly consultancyService: ConsultancyService;
  readonly importService: ImportService;
  readonly exportService: ExportService;
  readonly reportService: ReportService;
}

export interface ContainerOptions {
  readonly clock?: IClock;
  readonly idGenerator?: IIdGenerator;
  readonly crypto?: ICryptoService;
  readonly mailer?: IMailer;
  readonly spreadsheetReader?: ISpreadsheetReader;
  readonly spreadsheetWriter?: ISpreadsheetWriter;
}

export interface AppContainer {
  readonly healthProbe: IHealthProbe;
  readonly crypto: ICryptoService;
  readonly mailer: IMailer;
  readonly spreadsheetReader: ISpreadsheetReader;
  readonly spreadsheetWriter: ISpreadsheetWriter;
  readonly persistence: PersistenceContainer | null;
}

function createMailer(config: AppConfig, override?: IMailer): IMailer {
  if (override) return override;
  if (config.emailMode === 'resend' && config.resendApiKey) {
    return new ResendMailer({
      apiKey: config.resendApiKey,
      from: config.emailFrom,
    });
  }
  return new DemoPreviewMailer();
}

/**
 * Infrastructure Composition Root.
 * Wires Cloudflare D1 + Drizzle, Web Crypto, Mailer and Excel adapters into domain ports.
 * Migrating to PostgreSQL on Node.js 22 only replaces this factory.
 */
export function createContainer(config: AppConfig, options: ContainerOptions = {}): AppContainer {
  const clock = options.clock ?? systemClock;
  const idGenerator = options.idGenerator ?? cryptoIdGenerator;
  const crypto = options.crypto ?? new WebCryptoService();
  const mailer = createMailer(config, options.mailer);
  const spreadsheetReader = options.spreadsheetReader ?? new ExcelSpreadsheetReader();
  const spreadsheetWriter = options.spreadsheetWriter ?? new ExcelSpreadsheetWriter();
  const healthProbe = new D1HealthProbe(config.db);

  if (!config.db) {
    return { healthProbe, crypto, mailer, spreadsheetReader, spreadsheetWriter, persistence: null };
  }

  const db = createD1Drizzle(config.db);
  const repositories: Repositories = {
    tenants: new D1TenantRepository(db),
    users: new D1UserRepository(db),
    competencies: new D1CompetencyRepository(db),
    behaviors: new D1BehaviorRepository(db),
    questions: new D1QuestionRepository(db),
    projects: new D1ProjectRepository(db),
    assignments: new D1AssignmentRepository(db),
    answers: new D1AnswerRepository(db),
    sessions: new D1SessionRepository(db),
    magicLinks: new D1MagicLinkRepository(db),
    auditLogs: new D1AuditLogRepository(db),
    benchmarks: new D1BenchmarkRepository(db),
  };

  const seedService = new SeedService({
    tenants: repositories.tenants,
    users: repositories.users,
    competencies: repositories.competencies,
    behaviors: repositories.behaviors,
    questions: repositories.questions,
    projects: repositories.projects,
    assignments: repositories.assignments,
    answers: repositories.answers,
    clock,
    idGenerator,
  });

  const authService = new AuthService({
    tenants: repositories.tenants,
    users: repositories.users,
    sessions: repositories.sessions,
    magicLinks: repositories.magicLinks,
    auditLogs: repositories.auditLogs,
    crypto,
    mailer,
    clock,
    idGenerator,
    emailMode: config.emailMode,
    demoMode: config.demoMode,
  });

  const evaluationService = new EvaluationService({
    projects: repositories.projects,
    competencies: repositories.competencies,
    behaviors: repositories.behaviors,
    questions: repositories.questions,
    assignments: repositories.assignments,
    answers: repositories.answers,
    users: repositories.users,
    auditLogs: repositories.auditLogs,
    clock,
    idGenerator,
  });

  const adminProjectService = new AdminProjectService({
    tenants: repositories.tenants,
    projects: repositories.projects,
    assignments: repositories.assignments,
    users: repositories.users,
    magicLinks: repositories.magicLinks,
    auditLogs: repositories.auditLogs,
    crypto,
    mailer,
    clock,
    idGenerator,
    emailMode: config.emailMode,
  });

  const importService = new ImportService({
    tenants: repositories.tenants,
    users: repositories.users,
    projects: repositories.projects,
    assignments: repositories.assignments,
    auditLogs: repositories.auditLogs,
    spreadsheetReader,
    clock,
    idGenerator,
  });

  const exportService = new ExportService({
    projects: repositories.projects,
    competencies: repositories.competencies,
    behaviors: repositories.behaviors,
    questions: repositories.questions,
    assignments: repositories.assignments,
    answers: repositories.answers,
    users: repositories.users,
    auditLogs: repositories.auditLogs,
    spreadsheetWriter,
    clock,
    idGenerator,
  });

  const reportService = new ReportService({
    tenants: repositories.tenants,
    projects: repositories.projects,
    competencies: repositories.competencies,
    behaviors: repositories.behaviors,
    questions: repositories.questions,
    assignments: repositories.assignments,
    answers: repositories.answers,
    users: repositories.users,
    benchmarks: repositories.benchmarks,
    auditLogs: repositories.auditLogs,
    clock,
    idGenerator,
  });

  const questionnaireService = new QuestionnaireService({
    projects: repositories.projects,
    competencies: repositories.competencies,
    behaviors: repositories.behaviors,
    questions: repositories.questions,
    answers: repositories.answers,
    auditLogs: repositories.auditLogs,
    clock,
    idGenerator,
  });

  const brandingService = new BrandingService({
    tenants: repositories.tenants,
    auditLogs: repositories.auditLogs,
    clock,
    idGenerator,
  });

  const consultancyService = new ConsultancyService({
    tenants: repositories.tenants,
    users: repositories.users,
    projects: repositories.projects,
    competencies: repositories.competencies,
    behaviors: repositories.behaviors,
    questions: repositories.questions,
    assignments: repositories.assignments,
    sessions: repositories.sessions,
    auditLogs: repositories.auditLogs,
    clock,
    idGenerator,
  });

  return {
    healthProbe,
    crypto,
    mailer,
    spreadsheetReader,
    spreadsheetWriter,
    persistence: {
      repositories,
      seedService,
      authService,
      evaluationService,
      adminProjectService,
      questionnaireService,
      brandingService,
      consultancyService,
      importService,
      exportService,
      reportService,
    },
  };
}
