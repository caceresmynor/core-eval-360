import { NotFoundError } from '../errors';
import type { IClock } from '../ports/clock';
import type { IIdGenerator } from '../ports/id-generator';
import type {
  IAnswerRepository,
  IAssignmentRepository,
  IAuditLogRepository,
  IBehaviorRepository,
  IBenchmarkRepository,
  ICompetencyRepository,
  IProjectRepository,
  IQuestionRepository,
  ITenantRepository,
  IUserRepository,
} from '../ports/repositories';
import {
  computeIndividualReport,
  computeOrganizationalReport,
  type AnonymityThreshold,
  type IndividualAnalyticsReport,
  type ProjectAnalyticsReport,
} from './analytics-engine';

export interface ReportServiceDeps {
  readonly tenants: ITenantRepository;
  readonly projects: IProjectRepository;
  readonly competencies: ICompetencyRepository;
  readonly behaviors: IBehaviorRepository;
  readonly questions: IQuestionRepository;
  readonly assignments: IAssignmentRepository;
  readonly answers: IAnswerRepository;
  readonly users: IUserRepository;
  readonly benchmarks?: IBenchmarkRepository;
  readonly auditLogs: IAuditLogRepository;
  readonly clock: IClock;
  readonly idGenerator: IIdGenerator;
}

/**
 * Pure domain service for 360° psychometric organizational and individual reports (REP-01, SCALE-01, CONSULT-01).
 * Strictly isolated by `tenantId` and audited without PII.
 */
export class ReportService {
  private readonly deps: ReportServiceDeps;

  constructor(deps: ReportServiceDeps) {
    this.deps = deps;
  }

  async getProjectReport(
    tenantId: string,
    actorUserId: string,
    projectId: string,
    anonymityThreshold: AnonymityThreshold,
    requestId?: string,
    departmentFilter?: string,
  ): Promise<ProjectAnalyticsReport> {
    const project = await this.deps.projects.findById(tenantId, projectId);
    if (!project) {
      throw new NotFoundError('Proyecto no encontrado.');
    }

    const benchmarkGroup = project.benchmarkGroup?.trim() ?? '';
    const [tenant, competencies, assignments, historicalSamples] = await Promise.all([
      this.deps.tenants.findById(tenantId),
      this.deps.competencies.listForProject(tenantId, project.id),
      this.deps.assignments.listByProject(tenantId, project.id),
      benchmarkGroup && this.deps.benchmarks
        ? this.deps.benchmarks.listSamplesByBenchmarkGroup(benchmarkGroup)
        : Promise.resolve([]),
    ]);

    const competencyIds = competencies.map((c) => c.id);
    const [behaviors, questions] = await Promise.all([
      this.deps.behaviors.listByCompetencyIds(tenantId, competencyIds),
      this.deps.questions.listByCompetencyIds(tenantId, competencyIds),
    ]);

    const completedIds = assignments.filter((a) => a.status === 'COMPLETED').map((a) => a.id);
    const evaluateeIds = [...new Set(assignments.map((a) => a.evaluateeId))];

    const [answers, users] = await Promise.all([
      completedIds.length > 0
        ? this.deps.answers.listByAssignmentIds(tenantId, completedIds)
        : Promise.resolve([]),
      evaluateeIds.length > 0 ? this.deps.users.findByIds(tenantId, evaluateeIds) : Promise.resolve([]),
    ]);

    const now = this.deps.clock.now();
    const report = computeOrganizationalReport({
      project,
      tenantName: tenant?.name ?? 'Organización',
      competencies,
      behaviors,
      questions,
      assignments,
      answers,
      users,
      anonymityThreshold,
      departmentFilter: departmentFilter ?? null,
      historicalSamples,
      generatedAt: now,
    });

    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId,
      actorUserId,
      action: 'ADMIN_PROJECT_REPORT_VIEWED',
      resourceType: 'project',
      resourceId: project.id,
      metadataJson: JSON.stringify({
        projectId: project.id,
        anonymityThreshold,
        hasDepartmentFilter: Boolean(departmentFilter?.trim()),
      }),
      requestId: requestId ?? null,
      now,
    });

    return report;
  }

  async getIndividualReport(
    tenantId: string,
    actorUserId: string,
    projectId: string,
    evaluateeId: string,
    anonymityThreshold: AnonymityThreshold,
    requestId?: string,
  ): Promise<IndividualAnalyticsReport> {
    const [project, evaluatee] = await Promise.all([
      this.deps.projects.findById(tenantId, projectId),
      this.deps.users.findById(tenantId, evaluateeId),
    ]);

    if (!project) {
      throw new NotFoundError('Proyecto no encontrado.');
    }
    if (!evaluatee) {
      throw new NotFoundError('Persona evaluada no encontrada.');
    }

    const benchmarkGroup = project.benchmarkGroup?.trim() ?? '';
    const [tenant, competencies, assignments, historicalSamples] = await Promise.all([
      this.deps.tenants.findById(tenantId),
      this.deps.competencies.listForProject(tenantId, project.id),
      this.deps.assignments.listByProject(tenantId, project.id),
      benchmarkGroup && this.deps.benchmarks
        ? this.deps.benchmarks.listSamplesByBenchmarkGroup(benchmarkGroup)
        : Promise.resolve([]),
    ]);

    const competencyIds = competencies.map((c) => c.id);
    const [behaviors, questions] = await Promise.all([
      this.deps.behaviors.listByCompetencyIds(tenantId, competencyIds),
      this.deps.questions.listByCompetencyIds(tenantId, competencyIds),
    ]);

    const completedIds = assignments.filter((a) => a.status === 'COMPLETED').map((a) => a.id);
    const evaluateeIds = [...new Set([...assignments.map((a) => a.evaluateeId), evaluatee.id])];

    const [answers, users] = await Promise.all([
      completedIds.length > 0
        ? this.deps.answers.listByAssignmentIds(tenantId, completedIds)
        : Promise.resolve([]),
      evaluateeIds.length > 0 ? this.deps.users.findByIds(tenantId, evaluateeIds) : Promise.resolve([]),
    ]);

    const now = this.deps.clock.now();
    const report = computeIndividualReport(
      {
        project,
        tenantName: tenant?.name ?? 'Organización',
        competencies,
        behaviors,
        questions,
        assignments,
        answers,
        users,
        anonymityThreshold,
        historicalSamples,
        generatedAt: now,
      },
      evaluatee,
    );

    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId,
      actorUserId,
      action: 'ADMIN_INDIVIDUAL_REPORT_VIEWED',
      resourceType: 'project',
      resourceId: project.id,
      metadataJson: JSON.stringify({
        projectId: project.id,
        anonymityThreshold,
      }),
      requestId: requestId ?? null,
      now,
    });

    return report;
  }
}
