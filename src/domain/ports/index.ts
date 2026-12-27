/**
 * Domain ports (hexagonal architecture).
 *
 * Every side effect (persistence, mail, clock, IDs, logging) enters the domain
 * through these interfaces. Concrete adapters live in `src/infra/` and are wired
 * in the composition root (`src/api/`).
 *
 * Planned ports (added by their backlog items, always tenant-scoped):
 * - DB-01 / SEC-01: ITenantRepository, IUserRepository, ISessionRepository,
 *   IMagicLinkTokenRepository, IAuditLogRepository.
 * - BACK-01..03: IProjectRepository, IAssignmentRepository, IAnswerRepository,
 *   IExcelReader, IExcelWriter.
 * - SEC-01: IMailer, IRateLimiter, ITokenHasher.
 */
export type { IClock } from './clock';
export type { ICryptoService } from './crypto';
export type { IIdGenerator } from './id-generator';
export type { ILogger, LogContext, LogLevel } from './logger';
export type { IMailer, MagicLinkMailPayload, MailDispatchResult } from './mailer';
export type {
  ISpreadsheetReader,
  ISpreadsheetWriter,
  SpreadsheetSheetData,
  SpreadsheetCellValue,
  SpreadsheetRow,
} from './spreadsheet';
export type {
  CreateAssignmentRecord,
  CreateAuditLogRecord,
  CreateCompetencyRecord,
  CreateMagicLinkRecord,
  CreateProjectRecord,
  CreateQuestionRecord,
  CreateSessionRecord,
  CreateTenantRecord,
  CreateUserRecord,
  DbHealthStatus,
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
  UpsertAnswerRecord,
} from './repositories';
