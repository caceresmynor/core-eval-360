import type { Behavior, Competency, Project, Question } from '../../shared/entities';
import { resolveProjectScaleLabels, serializeProjectScaleLabels } from '../../shared/scale-labels';
import type {
  PerspectiveWeights,
  ProjectStatus,
  QuestionnaireQuestionType,
  QuestionType,
  ScaleLabels,
} from '../../shared/types';
import {
  isValidPerspectiveWeights,
  resolveProjectWeights,
  serializeProjectWeights,
} from '../../shared/weights';
import { ConflictError, NotFoundError, ValidationError } from '../errors';
import type { IClock } from '../ports/clock';
import type { IIdGenerator } from '../ports/id-generator';
import type {
  IAnswerRepository,
  IAuditLogRepository,
  IBehaviorRepository,
  ICompetencyRepository,
  IProjectRepository,
  IQuestionRepository,
} from '../ports/repositories';
import {
  STANDARD_BEHAVIORS,
  STANDARD_COMPETENCIES,
  STANDARD_QUESTIONS,
  type StandardCompetencyKey,
} from './standard-template';

export interface QuestionnaireServiceDeps {
  readonly projects: IProjectRepository;
  readonly competencies: ICompetencyRepository;
  readonly behaviors: IBehaviorRepository;
  readonly questions: IQuestionRepository;
  readonly answers: IAnswerRepository;
  readonly auditLogs: IAuditLogRepository;
  readonly clock: IClock;
  readonly idGenerator: IIdGenerator;
}

export interface QuestionnaireBehaviorDto {
  readonly id: string;
  readonly competencyId: string;
  readonly name: string;
  readonly description: string | null;
  readonly sortOrder: number;
  readonly questionCount: number;
  readonly answerCount: number;
  readonly hasAnswers: boolean;
}

export interface QuestionnaireQuestionDto {
  readonly id: string;
  readonly competencyId: string;
  readonly behaviorId: string | null;
  readonly prompt: string;
  readonly type: QuestionnaireQuestionType;
  readonly storageType: QuestionType;
  readonly scaleMin: number;
  readonly scaleMax: number;
  readonly targetScore: number | null;
  readonly required: boolean;
  readonly sortOrder: number;
  readonly answerCount: number;
  readonly hasAnswers: boolean;
}

export interface QuestionnaireCompetencyDto {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly sortOrder: number;
  readonly answerCount: number;
  readonly hasAnswers: boolean;
  readonly behaviors: readonly QuestionnaireBehaviorDto[];
  readonly questions: readonly QuestionnaireQuestionDto[];
}

export interface ProjectQuestionnaireDto {
  readonly project: {
    readonly id: string;
    readonly name: string;
    readonly description: string | null;
    readonly status: ProjectStatus;
    readonly scaleLabels: ScaleLabels | null;
  };
  readonly competencies: readonly QuestionnaireCompetencyDto[];
  readonly totalCompetencies: number;
  readonly totalBehaviors: number;
  readonly totalQuestions: number;
}

export interface ProjectWithWeights extends Project {
  readonly weights: PerspectiveWeights;
  readonly scaleLabels: ScaleLabels | null;
}

export interface CreateProjectCommand {
  readonly name: string;
  readonly description?: string | null | undefined;
  readonly status?: 'DRAFT' | 'ACTIVE' | undefined;
  readonly loadStandardTemplate?: boolean | undefined;
  readonly weights?: PerspectiveWeights | undefined;
  readonly scaleLabels?: ScaleLabels | null | undefined;
  readonly benchmarkGroup?: string | null | undefined;
}

export interface CreateProjectResult {
  readonly project: ProjectWithWeights;
  readonly templateLoaded: {
    readonly competenciesCreated: number;
    readonly behaviorsCreated: number;
    readonly questionsCreated: number;
  };
}

export interface CloneProjectCommand {
  readonly name: string;
  readonly description?: string | null | undefined;
  readonly status?: 'DRAFT' | 'ACTIVE' | undefined;
}

export interface CloneProjectResult {
  readonly project: ProjectWithWeights;
  readonly cloned: {
    readonly sourceProjectId: string;
    readonly competenciesCloned: number;
    readonly behaviorsCloned: number;
    readonly questionsCloned: number;
  };
}

export interface UpdateProjectCommand {
  readonly name?: string | undefined;
  readonly description?: string | null | undefined;
  readonly status?: ProjectStatus | undefined;
  readonly weights?: PerspectiveWeights | undefined;
  readonly scaleLabels?: ScaleLabels | null | undefined;
  readonly benchmarkGroup?: string | null | undefined;
}

export interface CreateCompetencyCommand {
  readonly name: string;
  readonly description?: string | null | undefined;
  readonly sortOrder?: number | undefined;
}

export interface UpdateCompetencyCommand {
  readonly name?: string | undefined;
  readonly description?: string | null | undefined;
  readonly sortOrder?: number | undefined;
}

export interface CreateBehaviorCommand {
  readonly name: string;
  readonly description?: string | null | undefined;
  readonly sortOrder?: number | undefined;
}

export interface UpdateBehaviorCommand {
  readonly name?: string | undefined;
  readonly description?: string | null | undefined;
  readonly sortOrder?: number | undefined;
}

export interface CreateQuestionCommand {
  readonly prompt: string;
  readonly type: QuestionnaireQuestionType;
  readonly scaleMin?: number | undefined;
  readonly scaleMax?: number | undefined;
  readonly behaviorId?: string | null | undefined;
  readonly targetScore?: number | null | undefined;
  readonly required?: boolean | undefined;
  readonly sortOrder?: number | undefined;
}

export interface UpdateQuestionCommand {
  readonly prompt?: string | undefined;
  readonly type?: QuestionnaireQuestionType | undefined;
  readonly scaleMin?: number | undefined;
  readonly scaleMax?: number | undefined;
  readonly behaviorId?: string | null | undefined;
  readonly targetScore?: number | null | undefined;
  readonly required?: boolean | undefined;
  readonly sortOrder?: number | undefined;
}

function toStorageQuestionType(type: QuestionnaireQuestionType): QuestionType {
  return type === 'SCALE' ? 'RATING' : 'OPEN';
}

function toApiQuestionType(type: QuestionType): QuestionnaireQuestionType {
  return type === 'RATING' ? 'SCALE' : 'TEXT';
}

function validateScaleRange(scaleMin: number, scaleMax: number): void {
  if (scaleMin !== 1 || (scaleMax !== 5 && scaleMax !== 7)) {
    throw new ValidationError('Las preguntas de escala deben usar un rango de 1 a 5 o de 1 a 7.');
  }
}

function validateTargetScore(targetScore: number | null, scaleMin: number, scaleMax: number): void {
  if (targetScore === null) return;
  if (!Number.isFinite(targetScore) || targetScore < scaleMin || targetScore > scaleMax) {
    throw new ValidationError(
      `El nivel mínimo esperado debe estar entre ${String(scaleMin)} y ${String(scaleMax)}.`,
    );
  }
}

function toBehaviorDto(
  behavior: Behavior,
  questionCount: number,
  answerCount: number,
): QuestionnaireBehaviorDto {
  return {
    id: behavior.id,
    competencyId: behavior.competencyId,
    name: behavior.name,
    description: behavior.description,
    sortOrder: behavior.sortOrder,
    questionCount,
    answerCount,
    hasAnswers: answerCount > 0,
  };
}

function toQuestionDto(question: Question, answerCount: number): QuestionnaireQuestionDto {
  return {
    id: question.id,
    competencyId: question.competencyId,
    behaviorId: question.behaviorId,
    prompt: question.prompt,
    type: toApiQuestionType(question.type),
    storageType: question.type,
    scaleMin: question.scaleMin,
    scaleMax: question.scaleMax,
    targetScore: question.targetScore,
    required: question.isRequired,
    sortOrder: question.displayOrder,
    answerCount,
    hasAnswers: answerCount > 0,
  };
}

function toCompetencyDto(
  competency: Competency,
  behaviors: readonly QuestionnaireBehaviorDto[],
  questions: readonly QuestionnaireQuestionDto[],
): QuestionnaireCompetencyDto {
  const answerCount = questions.reduce((sum, q) => sum + q.answerCount, 0);
  return {
    id: competency.id,
    name: competency.name,
    description: competency.description,
    sortOrder: competency.displayOrder,
    answerCount,
    hasAnswers: answerCount > 0,
    behaviors,
    questions,
  };
}

function toProjectWithWeights(project: Project): ProjectWithWeights {
  return {
    ...project,
    weights: resolveProjectWeights(project.weightsJson),
    scaleLabels: resolveProjectScaleLabels(project.scaleLabelsJson),
  };
}

/**
 * Pure domain service for Project lifecycle management, Project Cloning & 3-Level Questionnaire Builder
 * (CFG-01, METH-01, SCALE-01).
 * Enforces strict multi-tenant isolation, answer-integrity guards (409), and zero-PII audit logs.
 */
export class QuestionnaireService {
  private readonly deps: QuestionnaireServiceDeps;

  constructor(deps: QuestionnaireServiceDeps) {
    this.deps = deps;
  }

  async createProject(
    tenantId: string,
    actorUserId: string,
    input: CreateProjectCommand,
    requestId?: string,
  ): Promise<CreateProjectResult> {
    const trimmedName = input.name.trim();
    if (trimmedName.length < 2) {
      throw new ValidationError('El nombre del proyecto debe tener al menos 2 caracteres.');
    }

    const existing = await this.deps.projects.findByName(tenantId, trimmedName);
    if (existing) {
      throw new ConflictError('Ya existe un proyecto con ese nombre en tu organización.');
    }

    let weightsJson: string | null = null;
    if (input.weights !== undefined) {
      if (!isValidPerspectiveWeights(input.weights)) {
        throw new ValidationError('Los pesos de Jefe, Colaboradores y Pares deben sumar exactamente 100%.');
      }
      weightsJson = serializeProjectWeights(input.weights);
    }

    const scaleLabelsJson =
      input.scaleLabels !== undefined ? serializeProjectScaleLabels(input.scaleLabels) : null;

    const now = this.deps.clock.now();
    const status: ProjectStatus = input.status ?? 'ACTIVE';
    const description =
      input.description === undefined || input.description === null ? null : input.description.trim() || null;

    const rawBenchmarkGroup = input.benchmarkGroup?.trim() ?? '';
    const benchmarkGroup = rawBenchmarkGroup.length > 0 ? rawBenchmarkGroup : null;

    const project = await this.deps.projects.create({
      id: this.deps.idGenerator.newId(),
      tenantId,
      name: trimmedName,
      description,
      status,
      weightsJson,
      scaleLabelsJson,
      benchmarkGroup,
      now,
    });

    let competenciesCreated = 0;
    let behaviorsCreated = 0;
    let questionsCreated = 0;

    if (input.loadStandardTemplate === true) {
      const loaded = await this.preloadStandardTemplate(tenantId, now);
      competenciesCreated = loaded.competenciesCreated;
      behaviorsCreated = loaded.behaviorsCreated;
      questionsCreated = loaded.questionsCreated;
    }

    const resolvedProject = toProjectWithWeights(project);

    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId,
      actorUserId,
      action: 'ADMIN_PROJECT_CREATED',
      resourceType: 'project',
      resourceId: project.id,
      metadataJson: JSON.stringify({
        status: project.status,
        loadStandardTemplate: input.loadStandardTemplate === true,
        competenciesCreated,
        behaviorsCreated,
        questionsCreated,
        weights: resolvedProject.weights,
        hasScaleLabels: resolvedProject.scaleLabels !== null,
      }),
      requestId: requestId ?? null,
      now,
    });

    return {
      project: resolvedProject,
      templateLoaded: {
        competenciesCreated,
        behaviorsCreated,
        questionsCreated,
      },
    };
  }

  async cloneProject(
    tenantId: string,
    actorUserId: string,
    sourceProjectId: string,
    input: CloneProjectCommand,
    requestId?: string,
  ): Promise<CloneProjectResult> {
    const source = await this.requireProject(tenantId, sourceProjectId);

    const trimmedName = input.name.trim();
    if (trimmedName.length < 2) {
      throw new ValidationError('El nombre del nuevo proyecto debe tener al menos 2 caracteres.');
    }

    const duplicate = await this.deps.projects.findByName(tenantId, trimmedName);
    if (duplicate) {
      throw new ConflictError('Ya existe un proyecto con ese nombre en tu organización.');
    }

    const sourceCompetencies = await this.deps.competencies.listForProject(tenantId, source.id);
    const sourceCompIds = sourceCompetencies.map((c) => c.id);
    const [sourceBehaviors, sourceQuestions] = await Promise.all([
      this.deps.behaviors.listByCompetencyIds(tenantId, sourceCompIds),
      this.deps.questions.listByCompetencyIds(tenantId, sourceCompIds),
    ]);

    const now = this.deps.clock.now();
    const status: ProjectStatus = input.status ?? 'DRAFT';
    const description =
      input.description === undefined
        ? source.description
        : input.description === null
          ? null
          : input.description.trim() || null;

    const clonedProject = await this.deps.projects.create({
      id: this.deps.idGenerator.newId(),
      tenantId,
      name: trimmedName,
      description,
      status,
      weightsJson: source.weightsJson,
      scaleLabelsJson: source.scaleLabelsJson,
      benchmarkGroup: source.benchmarkGroup ?? null,
      now,
    });

    const competencyIdMap = new Map<string, string>();
    const behaviorIdMap = new Map<string, string>();

    try {
      for (const comp of sourceCompetencies) {
        const newCompId = this.deps.idGenerator.newId();
        await this.deps.competencies.create({
          id: newCompId,
          tenantId,
          projectId: clonedProject.id,
          name: comp.name,
          description: comp.description,
          displayOrder: comp.displayOrder,
          now,
        });
        competencyIdMap.set(comp.id, newCompId);
      }

      for (const beh of sourceBehaviors) {
        const mappedCompId = competencyIdMap.get(beh.competencyId);
        if (!mappedCompId) continue;
        const newBehaviorId = this.deps.idGenerator.newId();
        await this.deps.behaviors.create({
          id: newBehaviorId,
          tenantId,
          competencyId: mappedCompId,
          name: beh.name,
          description: beh.description,
          sortOrder: beh.sortOrder,
          now,
        });
        behaviorIdMap.set(beh.id, newBehaviorId);
      }

      let questionsCloned = 0;
      for (const q of sourceQuestions) {
        const mappedCompId = competencyIdMap.get(q.competencyId);
        if (!mappedCompId) continue;
        const mappedBehaviorId = q.behaviorId ? (behaviorIdMap.get(q.behaviorId) ?? null) : null;
        await this.deps.questions.create({
          id: this.deps.idGenerator.newId(),
          tenantId,
          competencyId: mappedCompId,
          behaviorId: mappedBehaviorId,
          prompt: q.prompt,
          type: q.type,
          scaleMin: q.scaleMin,
          scaleMax: q.scaleMax,
          targetScore: q.targetScore,
          isRequired: q.isRequired,
          displayOrder: q.displayOrder,
          now,
        });
        questionsCloned += 1;
      }

      await this.deps.auditLogs.append({
        id: this.deps.idGenerator.newId(),
        tenantId,
        actorUserId,
        action: 'ADMIN_PROJECT_CLONED',
        resourceType: 'project',
        resourceId: clonedProject.id,
        metadataJson: JSON.stringify({
          sourceProjectId: source.id,
          clonedProjectId: clonedProject.id,
          status: clonedProject.status,
          competenciesCloned: competencyIdMap.size,
          behaviorsCloned: behaviorIdMap.size,
          questionsCloned,
        }),
        requestId: requestId ?? null,
        now,
      });

      return {
        project: toProjectWithWeights(clonedProject),
        cloned: {
          sourceProjectId: source.id,
          competenciesCloned: competencyIdMap.size,
          behaviorsCloned: behaviorIdMap.size,
          questionsCloned,
        },
      };
    } catch (err) {
      // Best-effort atomic rollback if cloning fails mid-way (ON DELETE CASCADE removes cloned children).
      await this.deps.projects.delete(tenantId, clonedProject.id);
      throw err;
    }
  }

  async updateProject(
    tenantId: string,
    actorUserId: string,
    projectId: string,
    input: UpdateProjectCommand,
    requestId?: string,
  ): Promise<ProjectWithWeights> {
    const existing = await this.deps.projects.findById(tenantId, projectId);
    if (!existing) {
      throw new NotFoundError('El proyecto solicitado no existe.');
    }

    let nextName: string | undefined;
    if (input.name !== undefined) {
      const trimmed = input.name.trim();
      if (trimmed.length < 2) {
        throw new ValidationError('El nombre del proyecto debe tener al menos 2 caracteres.');
      }
      if (trimmed !== existing.name) {
        const duplicate = await this.deps.projects.findByName(tenantId, trimmed);
        if (duplicate && duplicate.id !== existing.id) {
          throw new ConflictError('Ya existe otro proyecto con ese nombre en tu organización.');
        }
      }
      nextName = trimmed;
    }

    const nextDescription =
      input.description === undefined
        ? undefined
        : input.description === null
          ? null
          : input.description.trim() || null;

    let nextWeightsJson: string | undefined;
    if (input.weights !== undefined) {
      if (!isValidPerspectiveWeights(input.weights)) {
        throw new ValidationError('Los pesos de Jefe, Colaboradores y Pares deben sumar exactamente 100%.');
      }
      nextWeightsJson = serializeProjectWeights(input.weights);
    }

    const nextScaleLabelsJson =
      input.scaleLabels !== undefined ? serializeProjectScaleLabels(input.scaleLabels) : undefined;

    const nextBenchmarkGroup =
      input.benchmarkGroup === undefined
        ? undefined
        : input.benchmarkGroup === null
          ? null
          : input.benchmarkGroup.trim() || null;

    const now = this.deps.clock.now();
    const updated = await this.deps.projects.update(tenantId, existing.id, {
      ...(nextName !== undefined ? { name: nextName } : {}),
      ...(nextDescription !== undefined ? { description: nextDescription } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(nextWeightsJson !== undefined ? { weightsJson: nextWeightsJson } : {}),
      ...(nextScaleLabelsJson !== undefined ? { scaleLabelsJson: nextScaleLabelsJson } : {}),
      ...(nextBenchmarkGroup !== undefined ? { benchmarkGroup: nextBenchmarkGroup } : {}),
      now,
    });

    if (!updated) {
      throw new NotFoundError('El proyecto solicitado no existe.');
    }

    const resolvedProject = toProjectWithWeights(updated);

    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId,
      actorUserId,
      action: 'ADMIN_PROJECT_UPDATED',
      resourceType: 'project',
      resourceId: updated.id,
      metadataJson: JSON.stringify({
        previousStatus: existing.status,
        newStatus: updated.status,
        nameUpdated: nextName !== undefined,
        descriptionUpdated: nextDescription !== undefined,
        weightsUpdated: nextWeightsJson !== undefined,
        scaleLabelsUpdated: nextScaleLabelsJson !== undefined,
        benchmarkGroupUpdated: nextBenchmarkGroup !== undefined,
        ...(nextWeightsJson !== undefined ? { weights: resolvedProject.weights } : {}),
      }),
      requestId: requestId ?? null,
      now,
    });

    return resolvedProject;
  }

  async getProjectQuestionnaire(tenantId: string, projectId: string): Promise<ProjectQuestionnaireDto> {
    const project = await this.requireProject(tenantId, projectId);

    const competencies = await this.deps.competencies.listForProject(tenantId, project.id);
    const competencyIds = competencies.map((c) => c.id);
    const [behaviors, questions] = await Promise.all([
      this.deps.behaviors.listByCompetencyIds(tenantId, competencyIds),
      this.deps.questions.listByCompetencyIds(tenantId, competencyIds),
    ]);

    const answerCounts = await this.deps.answers.countByQuestionIds(
      tenantId,
      questions.map((q) => q.id),
    );

    const questionsByCompetency = new Map<string, QuestionnaireQuestionDto[]>();
    const questionStatsByBehavior = new Map<string, { questionCount: number; answerCount: number }>();

    for (const q of questions) {
      const aCount = answerCounts.get(q.id) ?? 0;
      const list = questionsByCompetency.get(q.competencyId) ?? [];
      list.push(toQuestionDto(q, aCount));
      questionsByCompetency.set(q.competencyId, list);

      if (q.behaviorId) {
        const prev = questionStatsByBehavior.get(q.behaviorId) ?? { questionCount: 0, answerCount: 0 };
        prev.questionCount += 1;
        prev.answerCount += aCount;
        questionStatsByBehavior.set(q.behaviorId, prev);
      }
    }

    const behaviorsByCompetency = new Map<string, QuestionnaireBehaviorDto[]>();
    for (const beh of behaviors) {
      const stats = questionStatsByBehavior.get(beh.id) ?? { questionCount: 0, answerCount: 0 };
      const list = behaviorsByCompetency.get(beh.competencyId) ?? [];
      list.push(toBehaviorDto(beh, stats.questionCount, stats.answerCount));
      behaviorsByCompetency.set(beh.competencyId, list);
    }

    const competencyDtos = competencies.map((comp) => {
      const compBehaviors = [...(behaviorsByCompetency.get(comp.id) ?? [])].sort(
        (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'es'),
      );
      const items = [...(questionsByCompetency.get(comp.id) ?? [])].sort(
        (a, b) => a.sortOrder - b.sortOrder || a.prompt.localeCompare(b.prompt, 'es'),
      );
      return toCompetencyDto(comp, compBehaviors, items);
    });

    return {
      project: {
        id: project.id,
        name: project.name,
        description: project.description,
        status: project.status,
        scaleLabels: resolveProjectScaleLabels(project.scaleLabelsJson),
      },
      competencies: competencyDtos,
      totalCompetencies: competencyDtos.length,
      totalBehaviors: behaviors.length,
      totalQuestions: questions.length,
    };
  }

  async createCompetency(
    tenantId: string,
    actorUserId: string,
    projectId: string,
    input: CreateCompetencyCommand,
    requestId?: string,
  ): Promise<QuestionnaireCompetencyDto> {
    await this.requireProject(tenantId, projectId);

    const strictlyScoped = await this.deps.competencies.listStrictlyByProject(tenantId, projectId);
    const scopeProjectId = strictlyScoped.length > 0 ? projectId : null;

    const trimmedName = input.name.trim();
    const duplicate = await this.deps.competencies.findByName(tenantId, trimmedName, scopeProjectId);
    if (duplicate) {
      throw new ConflictError('Ya existe una competencia con ese nombre en este proyecto.');
    }

    const existingList = await this.deps.competencies.listForProject(tenantId, projectId);
    const nextOrder =
      input.sortOrder ??
      (existingList.length === 0 ? 1 : Math.max(...existingList.map((c) => c.displayOrder)) + 1);

    const now = this.deps.clock.now();
    const created = await this.deps.competencies.create({
      id: this.deps.idGenerator.newId(),
      tenantId,
      projectId: scopeProjectId,
      name: trimmedName,
      description:
        input.description === undefined || input.description === null
          ? null
          : input.description.trim() || null,
      displayOrder: nextOrder,
      now,
    });

    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId,
      actorUserId,
      action: 'ADMIN_QUESTIONNAIRE_UPDATED',
      resourceType: 'competency',
      resourceId: created.id,
      metadataJson: JSON.stringify({
        operation: 'CREATE_COMPETENCY',
        projectId,
      }),
      requestId: requestId ?? null,
      now,
    });

    return toCompetencyDto(created, [], []);
  }

  async updateCompetency(
    tenantId: string,
    actorUserId: string,
    projectId: string,
    competencyId: string,
    input: UpdateCompetencyCommand,
    requestId?: string,
  ): Promise<QuestionnaireCompetencyDto> {
    await this.requireProject(tenantId, projectId);
    const existing = await this.deps.competencies.findById(tenantId, competencyId);
    if (!existing) {
      throw new NotFoundError('La competencia solicitada no existe.');
    }

    let nextName: string | undefined;
    if (input.name !== undefined) {
      const trimmed = input.name.trim();
      if (trimmed !== existing.name) {
        const duplicate = await this.deps.competencies.findByName(tenantId, trimmed, existing.projectId);
        if (duplicate && duplicate.id !== existing.id) {
          throw new ConflictError('Ya existe otra competencia con ese nombre.');
        }
      }
      nextName = trimmed;
    }

    const nextDescription =
      input.description === undefined
        ? undefined
        : input.description === null
          ? null
          : input.description.trim() || null;

    const now = this.deps.clock.now();
    const updated = await this.deps.competencies.update(tenantId, existing.id, {
      ...(nextName !== undefined ? { name: nextName } : {}),
      ...(nextDescription !== undefined ? { description: nextDescription } : {}),
      ...(input.sortOrder !== undefined ? { displayOrder: input.sortOrder } : {}),
      now,
    });

    if (!updated) {
      throw new NotFoundError('La competencia solicitada no existe.');
    }

    const [compBehaviors, compQuestions] = await Promise.all([
      this.deps.behaviors.listByCompetency(tenantId, updated.id),
      this.deps.questions.listByCompetency(tenantId, updated.id),
    ]);
    const answerCounts = await this.deps.answers.countByQuestionIds(
      tenantId,
      compQuestions.map((q) => q.id),
    );

    const questionDtos = compQuestions.map((q) => toQuestionDto(q, answerCounts.get(q.id) ?? 0));
    const behaviorDtos = compBehaviors.map((b) => {
      const linked = questionDtos.filter((q) => q.behaviorId === b.id);
      return toBehaviorDto(
        b,
        linked.length,
        linked.reduce((sum, q) => sum + q.answerCount, 0),
      );
    });

    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId,
      actorUserId,
      action: 'ADMIN_QUESTIONNAIRE_UPDATED',
      resourceType: 'competency',
      resourceId: updated.id,
      metadataJson: JSON.stringify({
        operation: 'UPDATE_COMPETENCY',
        projectId,
      }),
      requestId: requestId ?? null,
      now,
    });

    return toCompetencyDto(updated, behaviorDtos, questionDtos);
  }

  async deleteCompetency(
    tenantId: string,
    actorUserId: string,
    projectId: string,
    competencyId: string,
    requestId?: string,
  ): Promise<{ readonly deleted: true; readonly competencyId: string; readonly removedQuestions: number }> {
    await this.requireProject(tenantId, projectId);
    const existing = await this.deps.competencies.findById(tenantId, competencyId);
    if (!existing) {
      throw new NotFoundError('La competencia solicitada no existe.');
    }

    const [compBehaviors, compQuestions] = await Promise.all([
      this.deps.behaviors.listByCompetency(tenantId, existing.id),
      this.deps.questions.listByCompetency(tenantId, existing.id),
    ]);
    const answerCounts = await this.deps.answers.countByQuestionIds(
      tenantId,
      compQuestions.map((q) => q.id),
    );

    const totalAnswers = [...answerCounts.values()].reduce((sum, count) => sum + count, 0);
    if (totalAnswers > 0) {
      throw new ConflictError(
        'No puedes eliminar esta competencia porque ya tiene respuestas registradas en evaluaciones.',
      );
    }

    for (const q of compQuestions) {
      await this.deps.questions.delete(tenantId, q.id);
    }
    for (const b of compBehaviors) {
      await this.deps.behaviors.delete(tenantId, b.id);
    }
    await this.deps.competencies.delete(tenantId, existing.id);

    const now = this.deps.clock.now();
    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId,
      actorUserId,
      action: 'ADMIN_QUESTIONNAIRE_UPDATED',
      resourceType: 'competency',
      resourceId: existing.id,
      metadataJson: JSON.stringify({
        operation: 'DELETE_COMPETENCY',
        projectId,
        removedBehaviors: compBehaviors.length,
        removedQuestions: compQuestions.length,
      }),
      requestId: requestId ?? null,
      now,
    });

    return {
      deleted: true,
      competencyId: existing.id,
      removedQuestions: compQuestions.length,
    };
  }

  // --- Level 2: Observable Behaviors CRUD (SCALE-01) ---

  async createBehavior(
    tenantId: string,
    actorUserId: string,
    projectId: string,
    competencyId: string,
    input: CreateBehaviorCommand,
    requestId?: string,
  ): Promise<QuestionnaireBehaviorDto> {
    await this.requireProject(tenantId, projectId);
    const competency = await this.deps.competencies.findById(tenantId, competencyId);
    if (!competency) {
      throw new NotFoundError('La competencia especificada no existe.');
    }

    const trimmedName = input.name.trim();
    const duplicate = await this.deps.behaviors.findByName(tenantId, competency.id, trimmedName);
    if (duplicate) {
      throw new ConflictError('Ya existe un comportamiento con ese nombre dentro de esta competencia.');
    }

    const existingList = await this.deps.behaviors.listByCompetency(tenantId, competency.id);
    const nextOrder =
      input.sortOrder ??
      (existingList.length === 0 ? 1 : Math.max(...existingList.map((b) => b.sortOrder)) + 1);

    const now = this.deps.clock.now();
    const created = await this.deps.behaviors.create({
      id: this.deps.idGenerator.newId(),
      tenantId,
      competencyId: competency.id,
      name: trimmedName,
      description:
        input.description === undefined || input.description === null
          ? null
          : input.description.trim() || null,
      sortOrder: nextOrder,
      now,
    });

    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId,
      actorUserId,
      action: 'ADMIN_QUESTIONNAIRE_UPDATED',
      resourceType: 'behavior',
      resourceId: created.id,
      metadataJson: JSON.stringify({
        operation: 'CREATE_BEHAVIOR',
        projectId,
        competencyId: competency.id,
      }),
      requestId: requestId ?? null,
      now,
    });

    return toBehaviorDto(created, 0, 0);
  }

  async updateBehavior(
    tenantId: string,
    actorUserId: string,
    projectId: string,
    behaviorId: string,
    input: UpdateBehaviorCommand,
    requestId?: string,
  ): Promise<QuestionnaireBehaviorDto> {
    await this.requireProject(tenantId, projectId);
    const existing = await this.deps.behaviors.findById(tenantId, behaviorId);
    if (!existing) {
      throw new NotFoundError('El comportamiento solicitado no existe.');
    }

    let nextName: string | undefined;
    if (input.name !== undefined) {
      const trimmed = input.name.trim();
      if (trimmed !== existing.name) {
        const duplicate = await this.deps.behaviors.findByName(tenantId, existing.competencyId, trimmed);
        if (duplicate && duplicate.id !== existing.id) {
          throw new ConflictError('Ya existe otro comportamiento con ese nombre en esta competencia.');
        }
      }
      nextName = trimmed;
    }

    const nextDescription =
      input.description === undefined
        ? undefined
        : input.description === null
          ? null
          : input.description.trim() || null;

    const now = this.deps.clock.now();
    const updated = await this.deps.behaviors.update(tenantId, existing.id, {
      ...(nextName !== undefined ? { name: nextName } : {}),
      ...(nextDescription !== undefined ? { description: nextDescription } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      now,
    });

    if (!updated) {
      throw new NotFoundError('El comportamiento solicitado no existe.');
    }

    const linkedQuestions = await this.deps.questions.listByBehavior(tenantId, updated.id);
    const answerCounts = await this.deps.answers.countByQuestionIds(
      tenantId,
      linkedQuestions.map((q) => q.id),
    );
    const totalAnswers = [...answerCounts.values()].reduce((sum, count) => sum + count, 0);

    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId,
      actorUserId,
      action: 'ADMIN_QUESTIONNAIRE_UPDATED',
      resourceType: 'behavior',
      resourceId: updated.id,
      metadataJson: JSON.stringify({
        operation: 'UPDATE_BEHAVIOR',
        projectId,
        competencyId: updated.competencyId,
      }),
      requestId: requestId ?? null,
      now,
    });

    return toBehaviorDto(updated, linkedQuestions.length, totalAnswers);
  }

  async deleteBehavior(
    tenantId: string,
    actorUserId: string,
    projectId: string,
    behaviorId: string,
    requestId?: string,
  ): Promise<{ readonly deleted: true; readonly behaviorId: string; readonly unlinkedQuestions: number }> {
    await this.requireProject(tenantId, projectId);
    const existing = await this.deps.behaviors.findById(tenantId, behaviorId);
    if (!existing) {
      throw new NotFoundError('El comportamiento solicitado no existe.');
    }

    const linkedQuestions = await this.deps.questions.listByBehavior(tenantId, existing.id);
    const answerCounts = await this.deps.answers.countByQuestionIds(
      tenantId,
      linkedQuestions.map((q) => q.id),
    );
    const totalAnswers = [...answerCounts.values()].reduce((sum, count) => sum + count, 0);
    if (totalAnswers > 0) {
      throw new ConflictError(
        'No puedes eliminar este comportamiento porque tiene preguntas con respuestas registradas.',
      );
    }

    const now = this.deps.clock.now();
    const unlinkedQuestions =
      linkedQuestions.length > 0 ? await this.deps.questions.clearBehaviorId(tenantId, existing.id, now) : 0;
    await this.deps.behaviors.delete(tenantId, existing.id);

    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId,
      actorUserId,
      action: 'ADMIN_QUESTIONNAIRE_UPDATED',
      resourceType: 'behavior',
      resourceId: existing.id,
      metadataJson: JSON.stringify({
        operation: 'DELETE_BEHAVIOR',
        projectId,
        competencyId: existing.competencyId,
        unlinkedQuestions,
      }),
      requestId: requestId ?? null,
      now,
    });

    return {
      deleted: true,
      behaviorId: existing.id,
      unlinkedQuestions,
    };
  }

  // --- Level 3: Questions CRUD ---

  async createQuestion(
    tenantId: string,
    actorUserId: string,
    projectId: string,
    competencyId: string,
    input: CreateQuestionCommand,
    requestId?: string,
  ): Promise<QuestionnaireQuestionDto> {
    await this.requireProject(tenantId, projectId);
    const competency = await this.deps.competencies.findById(tenantId, competencyId);
    if (!competency) {
      throw new NotFoundError('La competencia especificada no existe.');
    }

    let resolvedBehaviorId: string | null = null;
    if (input.behaviorId !== undefined && input.behaviorId !== null) {
      const behavior = await this.deps.behaviors.findById(tenantId, input.behaviorId);
      if (behavior?.competencyId !== competency.id) {
        throw new ValidationError('El comportamiento seleccionado no pertenece a esta competencia.');
      }
      resolvedBehaviorId = behavior.id;
    }

    const trimmedPrompt = input.prompt.trim();
    const duplicate = await this.deps.questions.findByPrompt(tenantId, competency.id, trimmedPrompt);
    if (duplicate) {
      throw new ConflictError('Ya existe una pregunta idéntica dentro de esta competencia.');
    }

    const storageType = toStorageQuestionType(input.type);
    const scaleMin = storageType === 'RATING' ? (input.scaleMin ?? 1) : 1;
    const scaleMax = storageType === 'RATING' ? (input.scaleMax ?? 7) : 7;
    let targetScore: number | null = null;
    if (storageType === 'RATING') {
      validateScaleRange(scaleMin, scaleMax);
      targetScore = input.targetScore ?? null;
      validateTargetScore(targetScore, scaleMin, scaleMax);
    }

    const existingQuestions = await this.deps.questions.listByTenant(tenantId);
    const nextOrder =
      input.sortOrder ??
      (existingQuestions.length === 0 ? 1 : Math.max(...existingQuestions.map((q) => q.displayOrder)) + 1);

    const now = this.deps.clock.now();
    const created = await this.deps.questions.create({
      id: this.deps.idGenerator.newId(),
      tenantId,
      competencyId: competency.id,
      behaviorId: resolvedBehaviorId,
      prompt: trimmedPrompt,
      type: storageType,
      scaleMin,
      scaleMax,
      targetScore,
      isRequired: input.required ?? true,
      displayOrder: nextOrder,
      now,
    });

    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId,
      actorUserId,
      action: 'ADMIN_QUESTIONNAIRE_UPDATED',
      resourceType: 'question',
      resourceId: created.id,
      metadataJson: JSON.stringify({
        operation: 'CREATE_QUESTION',
        projectId,
        competencyId: competency.id,
        hasBehavior: resolvedBehaviorId !== null,
        hasTargetScore: targetScore !== null,
        type: input.type,
      }),
      requestId: requestId ?? null,
      now,
    });

    return toQuestionDto(created, 0);
  }

  async updateQuestion(
    tenantId: string,
    actorUserId: string,
    projectId: string,
    questionId: string,
    input: UpdateQuestionCommand,
    requestId?: string,
  ): Promise<QuestionnaireQuestionDto> {
    await this.requireProject(tenantId, projectId);
    const existing = await this.deps.questions.findById(tenantId, questionId);
    if (!existing) {
      throw new NotFoundError('La pregunta solicitada no existe.');
    }

    let nextBehaviorId: string | null | undefined;
    if (input.behaviorId !== undefined) {
      if (input.behaviorId === null) {
        nextBehaviorId = null;
      } else {
        const behavior = await this.deps.behaviors.findById(tenantId, input.behaviorId);
        if (behavior?.competencyId !== existing.competencyId) {
          throw new ValidationError('El comportamiento seleccionado no pertenece a esta competencia.');
        }
        nextBehaviorId = behavior.id;
      }
    }

    const answerCounts = await this.deps.answers.countByQuestionIds(tenantId, [existing.id]);
    const answerCount = answerCounts.get(existing.id) ?? 0;

    const targetStorageType = input.type !== undefined ? toStorageQuestionType(input.type) : existing.type;
    const targetScaleMin = input.scaleMin ?? existing.scaleMin;
    const targetScaleMax = input.scaleMax ?? existing.scaleMax;

    const typeChanged = targetStorageType !== existing.type;
    const scaleChanged =
      targetStorageType === 'RATING' &&
      (targetScaleMin !== existing.scaleMin || targetScaleMax !== existing.scaleMax);

    if (answerCount > 0 && (typeChanged || scaleChanged)) {
      throw new ConflictError(
        'No puedes cambiar el tipo ni el rango de escala de una pregunta que ya tiene respuestas registradas.',
      );
    }

    let nextTargetScore: number | null | undefined;
    if (targetStorageType === 'RATING') {
      validateScaleRange(targetScaleMin, targetScaleMax);
      if (input.targetScore !== undefined) {
        validateTargetScore(input.targetScore, targetScaleMin, targetScaleMax);
        nextTargetScore = input.targetScore;
      } else if (existing.targetScore !== null) {
        validateTargetScore(existing.targetScore, targetScaleMin, targetScaleMax);
      }
    } else {
      nextTargetScore = null;
    }

    let nextPrompt: string | undefined;
    if (input.prompt !== undefined) {
      const trimmed = input.prompt.trim();
      if (trimmed !== existing.prompt) {
        const duplicate = await this.deps.questions.findByPrompt(tenantId, existing.competencyId, trimmed);
        if (duplicate && duplicate.id !== existing.id) {
          throw new ConflictError('Ya existe otra pregunta con ese mismo texto en esta competencia.');
        }
      }
      nextPrompt = trimmed;
    }

    const now = this.deps.clock.now();
    const updated = await this.deps.questions.update(tenantId, existing.id, {
      ...(nextBehaviorId !== undefined ? { behaviorId: nextBehaviorId } : {}),
      ...(nextPrompt !== undefined ? { prompt: nextPrompt } : {}),
      ...(input.type !== undefined ? { type: targetStorageType } : {}),
      ...(targetStorageType === 'RATING' ? { scaleMin: targetScaleMin, scaleMax: targetScaleMax } : {}),
      ...(nextTargetScore !== undefined ? { targetScore: nextTargetScore } : {}),
      ...(input.required !== undefined ? { isRequired: input.required } : {}),
      ...(input.sortOrder !== undefined ? { displayOrder: input.sortOrder } : {}),
      now,
    });

    if (!updated) {
      throw new NotFoundError('La pregunta solicitada no existe.');
    }

    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId,
      actorUserId,
      action: 'ADMIN_QUESTIONNAIRE_UPDATED',
      resourceType: 'question',
      resourceId: updated.id,
      metadataJson: JSON.stringify({
        operation: 'UPDATE_QUESTION',
        projectId,
        hasAnswers: answerCount > 0,
      }),
      requestId: requestId ?? null,
      now,
    });

    return toQuestionDto(updated, answerCount);
  }

  async deleteQuestion(
    tenantId: string,
    actorUserId: string,
    projectId: string,
    questionId: string,
    requestId?: string,
  ): Promise<{ readonly deleted: true; readonly questionId: string }> {
    await this.requireProject(tenantId, projectId);
    const existing = await this.deps.questions.findById(tenantId, questionId);
    if (!existing) {
      throw new NotFoundError('La pregunta solicitada no existe.');
    }

    const answerCounts = await this.deps.answers.countByQuestionIds(tenantId, [existing.id]);
    const answerCount = answerCounts.get(existing.id) ?? 0;
    if (answerCount > 0) {
      throw new ConflictError(
        'No puedes eliminar esta pregunta porque ya tiene respuestas registradas en evaluaciones.',
      );
    }

    await this.deps.questions.delete(tenantId, existing.id);

    const now = this.deps.clock.now();
    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId,
      actorUserId,
      action: 'ADMIN_QUESTIONNAIRE_UPDATED',
      resourceType: 'question',
      resourceId: existing.id,
      metadataJson: JSON.stringify({
        operation: 'DELETE_QUESTION',
        projectId,
      }),
      requestId: requestId ?? null,
      now,
    });

    return {
      deleted: true,
      questionId: existing.id,
    };
  }

  private async requireProject(tenantId: string, projectId: string): Promise<Project> {
    const project = await this.deps.projects.findById(tenantId, projectId);
    if (!project) {
      throw new NotFoundError('El proyecto solicitado no existe.');
    }
    return project;
  }

  private async preloadStandardTemplate(
    tenantId: string,
    now: number,
  ): Promise<{
    readonly competenciesCreated: number;
    readonly behaviorsCreated: number;
    readonly questionsCreated: number;
  }> {
    const competencyIdByKey = new Map<StandardCompetencyKey, string>();
    const behaviorIdByKey = new Map<string, string>();
    let competenciesCreated = 0;
    let behaviorsCreated = 0;
    let questionsCreated = 0;

    for (const compSpec of STANDARD_COMPETENCIES) {
      const existing = await this.deps.competencies.findByName(tenantId, compSpec.name, null);
      if (existing) {
        competencyIdByKey.set(compSpec.key, existing.id);
      } else {
        const created = await this.deps.competencies.create({
          id: this.deps.idGenerator.newId(),
          tenantId,
          projectId: null,
          name: compSpec.name,
          description: compSpec.description,
          displayOrder: compSpec.displayOrder,
          now,
        });
        competencyIdByKey.set(compSpec.key, created.id);
        competenciesCreated += 1;
      }
    }

    for (const behSpec of STANDARD_BEHAVIORS) {
      const competencyId = competencyIdByKey.get(behSpec.competencyKey);
      if (!competencyId) continue;
      const existing = await this.deps.behaviors.findByName(tenantId, competencyId, behSpec.name);
      if (existing) {
        behaviorIdByKey.set(behSpec.key, existing.id);
      } else {
        const created = await this.deps.behaviors.create({
          id: this.deps.idGenerator.newId(),
          tenantId,
          competencyId,
          name: behSpec.name,
          description: behSpec.description,
          sortOrder: behSpec.sortOrder,
          now,
        });
        behaviorIdByKey.set(behSpec.key, created.id);
        behaviorsCreated += 1;
      }
    }

    for (const qSpec of STANDARD_QUESTIONS) {
      const competencyId = competencyIdByKey.get(qSpec.competencyKey);
      if (!competencyId) continue;
      const behaviorId = qSpec.behaviorKey ? (behaviorIdByKey.get(qSpec.behaviorKey) ?? null) : null;
      const existing = await this.deps.questions.findByPrompt(tenantId, competencyId, qSpec.prompt);
      if (!existing) {
        await this.deps.questions.create({
          id: this.deps.idGenerator.newId(),
          tenantId,
          competencyId,
          behaviorId,
          prompt: qSpec.prompt,
          type: qSpec.type,
          scaleMin: qSpec.scaleMin,
          scaleMax: qSpec.scaleMax,
          targetScore: qSpec.targetScore,
          isRequired: qSpec.isRequired,
          displayOrder: qSpec.displayOrder,
          now,
        });
        questionsCreated += 1;
      }
    }

    return { competenciesCreated, behaviorsCreated, questionsCreated };
  }
}
