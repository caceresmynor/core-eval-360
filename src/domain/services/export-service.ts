import type { Answer } from '../../shared/entities';
import { NotFoundError } from '../errors';
import type { IClock } from '../ports/clock';
import type { IIdGenerator } from '../ports/id-generator';
import type {
  IAnswerRepository,
  IAssignmentRepository,
  IAuditLogRepository,
  IBehaviorRepository,
  ICompetencyRepository,
  IProjectRepository,
  IQuestionRepository,
  IUserRepository,
} from '../ports/repositories';
import type { ISpreadsheetWriter, SpreadsheetRow } from '../ports/spreadsheet';
import { sanitizeOptionalSpreadsheetCell, sanitizeSpreadsheetCell } from '../utils/spreadsheet-security';

export interface ExportServiceDeps {
  readonly projects: IProjectRepository;
  readonly competencies: ICompetencyRepository;
  readonly behaviors: IBehaviorRepository;
  readonly questions: IQuestionRepository;
  readonly assignments: IAssignmentRepository;
  readonly answers: IAnswerRepository;
  readonly users: IUserRepository;
  readonly auditLogs: IAuditLogRepository;
  readonly spreadsheetWriter: ISpreadsheetWriter;
  readonly clock: IClock;
  readonly idGenerator: IIdGenerator;
}

export const EXPORT_SUMMARY_SHEET_NAME = 'ResumenSeguimiento';
export const EXPORT_DETAIL_SHEET_NAME = 'Evaluaciones360';

export const EXPORT_SUMMARY_COLUMNS = [
  'ProjectName',
  'Status',
  'Relationship',
  'EvaluatorName',
  'EvaluatorEmail',
  'EvaluatorPhone',
  'EvaluateeName',
  'EvaluateeEmail',
  'CompletedAt',
  'AnsweredCount',
  'TotalQuestions',
] as const;

export const EXPORT_COLUMNS = [
  'ProjectName',
  'AssignmentId',
  'AssignmentStatus',
  'CompletedAt',
  'Relationship',
  'EvaluatorName',
  'EvaluatorEmail',
  'EvaluateeName',
  'EvaluateeEmail',
  'EvaluateeDepartment',
  'EvaluateePosition',
  'CompetencyName',
  'BehaviorName',
  'QuestionPrompt',
  'QuestionType',
  'RatingValue',
  'TextValue',
] as const;

/** Column widths (characters) so no header or name is cut off when opening the workbook. */
export const EXPORT_SUMMARY_COLUMN_WIDTHS: readonly number[] = [26, 14, 18, 28, 34, 18, 28, 34, 24, 16, 16];
export const EXPORT_DETAIL_COLUMN_WIDTHS: readonly number[] = [
  26, 38, 20, 24, 18, 28, 34, 28, 34, 24, 26, 28, 34, 52, 16, 14, 44,
];

const SUMMARY_STATUS_LABELS: ReadonlyMap<string, string> = new Map([
  ['PENDING', 'Pendiente'],
  ['COMPLETED', 'Completada'],
]);

const SUMMARY_RELATIONSHIP_LABELS: ReadonlyMap<string, string> = new Map([
  ['SELF', 'Autoevaluación'],
  ['MANAGER', 'Jefe'],
  ['PEER', 'Par'],
  ['DIRECT_REPORT', 'Colaborador'],
  ['OTHER', 'Otro'],
]);

function translateLabel(labels: ReadonlyMap<string, string>, raw: string): string {
  return labels.get(raw) ?? raw;
}

/** Formats epoch millis as `YYYY-MM-DD HH:mm UTC` (no locale dependencies). */
export function formatUtcMinutes(epochMs: number): string {
  const iso = new Date(epochMs).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

export interface ExportSummaryRow {
  readonly ProjectName: string;
  readonly Status: string;
  readonly Relationship: string;
  readonly EvaluatorName: string;
  readonly EvaluatorEmail: string;
  readonly EvaluatorPhone: string;
  readonly EvaluateeName: string;
  readonly EvaluateeEmail: string;
  readonly CompletedAt: string;
  readonly AnsweredCount: number;
  readonly TotalQuestions: number;
}

export interface ExportRawRow {
  readonly ProjectName: string;
  readonly AssignmentId: string;
  readonly AssignmentStatus: string;
  readonly CompletedAt: string;
  readonly Relationship: string;
  readonly EvaluatorName: string;
  readonly EvaluatorEmail: string;
  readonly EvaluateeName: string;
  readonly EvaluateeEmail: string;
  readonly EvaluateeDepartment: string;
  readonly EvaluateePosition: string;
  readonly CompetencyName: string;
  readonly BehaviorName: string;
  readonly QuestionPrompt: string;
  readonly QuestionType: string;
  readonly RatingValue: number | null;
  readonly TextValue: string;
}

export interface ExportJsonResult {
  readonly projectId: string;
  readonly projectName: string;
  readonly columns: readonly string[];
  readonly rows: readonly ExportRawRow[];
}

export interface ExportXlsxResult {
  readonly filename: string;
  readonly bytes: Uint8Array;
  readonly rowCount: number;
  readonly summaryRowCount: number;
}

function safeFilenameSlug(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug.length > 0 ? slug : 'project';
}

function isAnswerProvided(answer: Answer | undefined): boolean {
  if (!answer) return false;
  if (answer.ratingValue !== null) return true;
  return answer.textValue !== null && answer.textValue.trim().length > 0;
}

/**
 * Pure raw-data export service (BACK-02, HOTFIX-01, CONSULT-01).
 * Enforces Zero-Trust Multi-Tenant scoping and OWASP Formula Injection sanitization
 * across every text cell in JSON and both `.xlsx` worksheets (`ResumenSeguimiento` and `Evaluaciones360`).
 */
export class ExportService {
  private readonly deps: ExportServiceDeps;

  constructor(deps: ExportServiceDeps) {
    this.deps = deps;
  }

  async exportProjectJson(
    tenantId: string,
    actorUserId: string,
    projectId: string,
    requestId?: string,
  ): Promise<ExportJsonResult> {
    const built = await this.buildSanitizedExport(tenantId, projectId);
    await this.recordAudit(tenantId, actorUserId, projectId, 'json', built.rows.length, requestId);

    return {
      projectId: built.projectId,
      projectName: built.projectName,
      columns: [...EXPORT_COLUMNS],
      rows: built.rows,
    };
  }

  async exportProjectXlsx(
    tenantId: string,
    actorUserId: string,
    projectId: string,
    requestId?: string,
  ): Promise<ExportXlsxResult> {
    const built = await this.buildSanitizedExport(tenantId, projectId);

    const summarySheetRows: SpreadsheetRow[] = [
      [...EXPORT_SUMMARY_COLUMNS],
      ...built.summaryRows.map((row): SpreadsheetRow => [
        row.ProjectName,
        row.Status,
        row.Relationship,
        row.EvaluatorName,
        row.EvaluatorEmail,
        row.EvaluatorPhone,
        row.EvaluateeName,
        row.EvaluateeEmail,
        row.CompletedAt,
        row.AnsweredCount,
        row.TotalQuestions,
      ]),
    ];

    const detailSheetRows: SpreadsheetRow[] = [
      [...EXPORT_COLUMNS],
      ...built.rows.map((row): SpreadsheetRow => [
        row.ProjectName,
        row.AssignmentId,
        row.AssignmentStatus,
        row.CompletedAt,
        row.Relationship,
        row.EvaluatorName,
        row.EvaluatorEmail,
        row.EvaluateeName,
        row.EvaluateeEmail,
        row.EvaluateeDepartment,
        row.EvaluateePosition,
        row.CompetencyName,
        row.BehaviorName,
        row.QuestionPrompt,
        row.QuestionType,
        row.RatingValue,
        row.TextValue,
      ]),
    ];

    const bytes = await this.deps.spreadsheetWriter.writeSheets([
      {
        name: EXPORT_SUMMARY_SHEET_NAME,
        rows: summarySheetRows,
        columnWidths: EXPORT_SUMMARY_COLUMN_WIDTHS,
      },
      {
        name: EXPORT_DETAIL_SHEET_NAME,
        rows: detailSheetRows,
        columnWidths: EXPORT_DETAIL_COLUMN_WIDTHS,
      },
    ]);
    await this.recordAudit(tenantId, actorUserId, projectId, 'xlsx', built.rows.length, requestId);

    return {
      filename: `core-eval-360-${safeFilenameSlug(built.projectName)}.xlsx`,
      bytes,
      rowCount: built.rows.length,
      summaryRowCount: built.summaryRows.length,
    };
  }

  private async buildSanitizedExport(
    tenantId: string,
    projectId: string,
  ): Promise<{
    readonly projectId: string;
    readonly projectName: string;
    readonly summaryRows: readonly ExportSummaryRow[];
    readonly rows: readonly ExportRawRow[];
  }> {
    const project = await this.deps.projects.findById(tenantId, projectId);
    if (!project) {
      throw new NotFoundError('El proyecto solicitado no existe.');
    }

    const [competencies, assignments] = await Promise.all([
      this.deps.competencies.listForProject(tenantId, project.id),
      this.deps.assignments.listByProject(tenantId, project.id),
    ]);

    const competencyIds = competencies.map((c) => c.id);
    const [behaviors, questions] = await Promise.all([
      this.deps.behaviors.listByCompetencyIds(tenantId, competencyIds),
      this.deps.questions.listByCompetencyIds(tenantId, competencyIds),
    ]);

    const userIds = assignments.flatMap((a) => [a.evaluatorId, a.evaluateeId]);
    const assignmentIds = assignments.map((a) => a.id);

    const [users, answers] = await Promise.all([
      this.deps.users.findByIds(tenantId, userIds),
      this.deps.answers.listByAssignmentIds(tenantId, assignmentIds),
    ]);

    const userMap = new Map(users.map((u) => [u.id, u]));
    const competencyMap = new Map(competencies.map((c) => [c.id, c]));
    const behaviorMap = new Map(behaviors.map((b) => [b.id, b]));
    const answerMap = new Map<string, Answer>(answers.map((a) => [`${a.assignmentId}:${a.questionId}`, a]));

    const sortedQuestions = [...questions].sort((a, b) => {
      const compA = competencyMap.get(a.competencyId)?.displayOrder ?? 0;
      const compB = competencyMap.get(b.competencyId)?.displayOrder ?? 0;
      if (compA !== compB) return compA - compB;
      return a.displayOrder - b.displayOrder;
    });

    const summaryRows: ExportSummaryRow[] = [];
    const rows: ExportRawRow[] = [];
    const safeProjectName = sanitizeSpreadsheetCell(project.name);

    const orderedAssignments = [...assignments].sort((a, b) => {
      const statusRankA = a.status === 'PENDING' ? 0 : 1;
      const statusRankB = b.status === 'PENDING' ? 0 : 1;
      if (statusRankA !== statusRankB) return statusRankA - statusRankB;
      const evalNameA = userMap.get(a.evaluatorId)?.name ?? '';
      const evalNameB = userMap.get(b.evaluatorId)?.name ?? '';
      const byEvaluator = evalNameA.localeCompare(evalNameB);
      if (byEvaluator !== 0) return byEvaluator;
      const eeNameA = userMap.get(a.evaluateeId)?.name ?? '';
      const eeNameB = userMap.get(b.evaluateeId)?.name ?? '';
      return eeNameA.localeCompare(eeNameB);
    });

    for (const asgn of orderedAssignments) {
      const evaluator = userMap.get(asgn.evaluatorId);
      const evaluatee = userMap.get(asgn.evaluateeId);
      if (!evaluator || !evaluatee) continue;

      const completedAtIso = asgn.completedAt !== null ? new Date(asgn.completedAt).toISOString() : '';

      const completedAtDisplay = asgn.completedAt !== null ? formatUtcMinutes(asgn.completedAt) : '';

      let answeredCount = 0;
      for (const q of sortedQuestions) {
        if (isAnswerProvided(answerMap.get(`${asgn.id}:${q.id}`))) {
          answeredCount += 1;
        }
      }

      const summaryEvalEmail = evaluator.whatsappOnly === true ? 'Solo WhatsApp' : evaluator.email;
      const summaryTargetEmail = evaluatee.whatsappOnly === true ? 'Solo WhatsApp' : evaluatee.email;
      const safeEvalDept = sanitizeOptionalSpreadsheetCell(evaluatee.department);
      const safeEvalPos = sanitizeOptionalSpreadsheetCell(evaluatee.position);

      summaryRows.push({
        ProjectName: safeProjectName,
        Status: sanitizeSpreadsheetCell(translateLabel(SUMMARY_STATUS_LABELS, asgn.status)),
        Relationship: sanitizeSpreadsheetCell(translateLabel(SUMMARY_RELATIONSHIP_LABELS, asgn.relationship)),
        EvaluatorName: sanitizeSpreadsheetCell(evaluator.name),
        EvaluatorEmail: sanitizeSpreadsheetCell(summaryEvalEmail),
        EvaluatorPhone: sanitizeOptionalSpreadsheetCell(evaluator.phone),
        EvaluateeName: sanitizeSpreadsheetCell(evaluatee.name),
        EvaluateeEmail: sanitizeSpreadsheetCell(summaryTargetEmail),
        CompletedAt: sanitizeSpreadsheetCell(completedAtDisplay),
        AnsweredCount: answeredCount,
        TotalQuestions: sortedQuestions.length,
      });

      if (sortedQuestions.length === 0) {
        rows.push({
          ProjectName: safeProjectName,
          AssignmentId: sanitizeSpreadsheetCell(asgn.id),
          AssignmentStatus: sanitizeSpreadsheetCell(asgn.status),
          CompletedAt: sanitizeSpreadsheetCell(completedAtIso),
          Relationship: sanitizeSpreadsheetCell(asgn.relationship),
          EvaluatorName: sanitizeSpreadsheetCell(evaluator.name),
          EvaluatorEmail: sanitizeSpreadsheetCell(evaluator.email),
          EvaluateeName: sanitizeSpreadsheetCell(evaluatee.name),
          EvaluateeEmail: sanitizeSpreadsheetCell(evaluatee.email),
          EvaluateeDepartment: safeEvalDept,
          EvaluateePosition: safeEvalPos,
          CompetencyName: '',
          BehaviorName: '',
          QuestionPrompt: '',
          QuestionType: '',
          RatingValue: null,
          TextValue: '',
        });
        continue;
      }

      for (const q of sortedQuestions) {
        const comp = competencyMap.get(q.competencyId);
        const beh = q.behaviorId ? behaviorMap.get(q.behaviorId) : undefined;
        const ans = answerMap.get(`${asgn.id}:${q.id}`);
        rows.push({
          ProjectName: safeProjectName,
          AssignmentId: sanitizeSpreadsheetCell(asgn.id),
          AssignmentStatus: sanitizeSpreadsheetCell(asgn.status),
          CompletedAt: sanitizeSpreadsheetCell(completedAtIso),
          Relationship: sanitizeSpreadsheetCell(asgn.relationship),
          EvaluatorName: sanitizeSpreadsheetCell(evaluator.name),
          EvaluatorEmail: sanitizeSpreadsheetCell(evaluator.email),
          EvaluateeName: sanitizeSpreadsheetCell(evaluatee.name),
          EvaluateeEmail: sanitizeSpreadsheetCell(evaluatee.email),
          EvaluateeDepartment: safeEvalDept,
          EvaluateePosition: safeEvalPos,
          CompetencyName: sanitizeOptionalSpreadsheetCell(comp?.name),
          BehaviorName: sanitizeOptionalSpreadsheetCell(beh?.name),
          QuestionPrompt: sanitizeSpreadsheetCell(q.prompt),
          QuestionType: sanitizeSpreadsheetCell(q.type),
          RatingValue: ans?.ratingValue ?? null,
          TextValue: sanitizeOptionalSpreadsheetCell(ans?.textValue),
        });
      }
    }

    return {
      projectId: project.id,
      projectName: project.name,
      summaryRows,
      rows,
    };
  }

  private async recordAudit(
    tenantId: string,
    actorUserId: string,
    projectId: string,
    format: 'xlsx' | 'json',
    rowCount: number,
    requestId?: string,
  ): Promise<void> {
    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId,
      actorUserId,
      action: 'PROJECT_EXPORT_EXECUTED',
      resourceType: 'project',
      resourceId: projectId,
      metadataJson: JSON.stringify({ format, rowCount }),
      requestId: requestId ?? null,
      now: this.deps.clock.now(),
    });
  }
}
