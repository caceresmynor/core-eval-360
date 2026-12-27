import type { Competency, Project, Question } from '../../shared/entities';
import type {
  PerspectiveWeights,
  ProjectStatus,
  QuestionnaireQuestionType,
  QuestionType,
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
  ICompetencyRepository,
  IProjectRepository,
  IQuestionRepository,
} from '../ports/repositories';
import { STANDARD_COMPETENCIES, STANDARD_QUESTIONS, type StandardCompetencyKey } from './standard-template';

export interface QuestionnaireServiceDeps {
  readonly projects: IProjectRepository;
  readonly competencies: ICompetencyRepository;
  readonly questions: IQuestionRepository;
  readonly answers: IAnswerRepository;
  readonly auditLogs: IAuditLogRepository;
  readonly clock: IClock;
  readonly idGenerator: IIdGenerator;
}

export interface QuestionnaireQuestionDto {
  readonly id: string;
  readonly competencyId: string;
  readonly prompt: string;
  readonly type: QuestionnaireQuestionType;
  readonly storageType: QuestionType;
  readonly scaleMin: number;
  readonly scaleMax: number;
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
  readonly questions: readonly QuestionnaireQuestionDto[];
}

export interface ProjectQuestionnaireDto {
  readonly project: {
    readonly id: string;
    readonly name: string;
    readonly description: string | null;
    readonly status: ProjectStatus;
  };
  readonly competencies: readonly QuestionnaireCompetencyDto[];
  readonly totalCompetencies: number;
  readonly totalQuestions: number;
}

export interface ProjectWithWeights extends Project {
  readonly weights: PerspectiveWeights;
}

export interface CreateProjectCommand {
  readonly name: string;
  readonly description?: string | null | undefined;
  readonly status?: 'DRAFT' | 'ACTIVE' | undefined;
  readonly loadStandardTemplate?: boolean | undefined;
  readonly weights?: PerspectiveWeights | undefined;
}

export interface CreateProjectResult {
  readonly project: ProjectWithWeights;
  readonly templateLoaded: {
    readonly competenciesCreated: number;
    readonly questionsCreated: number;
  };
}

export interface UpdateProjectCommand {
  readonly name?: string | undefined;
  readonly description?: string | null | undefined;
  readonly status?: ProjectStatus | undefined;
  readonly weights?: PerspectiveWeights | undefined;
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

export interface CreateQuestionCommand {
  readonly prompt: string;
  readonly type: QuestionnaireQuestionType;
  readonly scaleMin?: number | undefined;
  readonly scaleMax?: number | undefined;
  readonly required?: boolean | undefined;
  readonly sortOrder?: number | undefined;
}

export interface UpdateQuestionCommand {
  readonly prompt?: string | undefined;
  readonly type?: QuestionnaireQuestionType | undefined;
  readonly scaleMin?: number | undefined;
  readonly scaleMax?: number | undefined;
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

function toQuestionDto(question: Question, answerCount: number): QuestionnaireQuestionDto {
  return {
    id: question.id,
    competencyId: question.competencyId,
    prompt: question.prompt,
    type: toApiQuestionType(question.type),
    storageType: question.type,
    scaleMin: question.scaleMin,
    scaleMax: question.scaleMax,
    required: question.isRequired,
    sortOrder: question.displayOrder,
    answerCount,
    hasAnswers: answerCount > 0,
  };
}

function toCompetencyDto(
  competency: Competency,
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
    questions,
  };
}

/**
 * Pure domain service for Project lifecycle management & Questionnaire Builder (CFG-01).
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

    const now = this.deps.clock.now();
    const status: ProjectStatus = input.status ?? 'ACTIVE';
    const description =
      input.description === undefined || input.description === null ? null : input.description.trim() || null;

    const project = await this.deps.projects.create({
      id: this.deps.idGenerator.newId(),
      tenantId,
      name: trimmedName,
      description,
      status,
      weightsJson,
      now,
    });

    let competenciesCreated = 0;
    let questionsCreated = 0;

    if (input.loadStandardTemplate === true) {
      const loaded = await this.preloadStandardTemplate(tenantId, now);
      competenciesCreated = loaded.competenciesCreated;
      questionsCreated = loaded.questionsCreated;
    }

    const resolvedWeights = resolveProjectWeights(project.weightsJson);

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
        questionsCreated,
        weights: resolvedWeights,
      }),
      requestId: requestId ?? null,
      now,
    });

    return {
      project: { ...project, weights: resolvedWeights },
      templateLoaded: {
        competenciesCreated,
        questionsCreated,
      },
    };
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

    const now = this.deps.clock.now();
    const updated = await this.deps.projects.update(tenantId, existing.id, {
      ...(nextName !== undefined ? { name: nextName } : {}),
      ...(nextDescription !== undefined ? { description: nextDescription } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(nextWeightsJson !== undefined ? { weightsJson: nextWeightsJson } : {}),
      now,
    });

    if (!updated) {
      throw new NotFoundError('El proyecto solicitado no existe.');
    }

    const resolvedWeights = resolveProjectWeights(updated.weightsJson);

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
        ...(nextWeightsJson !== undefined ? { weights: resolvedWeights } : {}),
      }),
      requestId: requestId ?? null,
      now,
    });

    return { ...updated, weights: resolvedWeights };
  }

  async getProjectQuestionnaire(tenantId: string, projectId: string): Promise<ProjectQuestionnaireDto> {
    const project = await this.deps.projects.findById(tenantId, projectId);
    if (!project) {
      throw new NotFoundError('El proyecto solicitado no existe.');
    }

    const [competencies, questions] = await Promise.all([
      this.deps.competencies.listByTenant(tenantId),
      this.deps.questions.listByTenant(tenantId),
    ]);

    const answerCounts = await this.deps.answers.countByQuestionIds(
      tenantId,
      questions.map((q) => q.id),
    );

    const questionsByCompetency = new Map<string, QuestionnaireQuestionDto[]>();
    for (const q of questions) {
      const list = questionsByCompetency.get(q.competencyId) ?? [];
      list.push(toQuestionDto(q, answerCounts.get(q.id) ?? 0));
      questionsByCompetency.set(q.competencyId, list);
    }

    const competencyDtos = competencies.map((comp) => {
      const items = [...(questionsByCompetency.get(comp.id) ?? [])].sort(
        (a, b) => a.sortOrder - b.sortOrder || a.prompt.localeCompare(b.prompt, 'es'),
      );
      return toCompetencyDto(comp, items);
    });

    return {
      project: {
        id: project.id,
        name: project.name,
        description: project.description,
        status: project.status,
      },
      competencies: competencyDtos,
      totalCompetencies: competencyDtos.length,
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

    const trimmedName = input.name.trim();
    const duplicate = await this.deps.competencies.findByName(tenantId, trimmedName);
    if (duplicate) {
      throw new ConflictError('Ya existe una competencia con ese nombre en tu organización.');
    }

    const existingList = await this.deps.competencies.listByTenant(tenantId);
    const nextOrder =
      input.sortOrder ??
      (existingList.length === 0 ? 1 : Math.max(...existingList.map((c) => c.displayOrder)) + 1);

    const now = this.deps.clock.now();
    const created = await this.deps.competencies.create({
      id: this.deps.idGenerator.newId(),
      tenantId,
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

    return toCompetencyDto(created, []);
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
        const duplicate = await this.deps.competencies.findByName(tenantId, trimmed);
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

    const compQuestions = await this.deps.questions.listByCompetency(tenantId, updated.id);
    const answerCounts = await this.deps.answers.countByQuestionIds(
      tenantId,
      compQuestions.map((q) => q.id),
    );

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

    return toCompetencyDto(
      updated,
      compQuestions.map((q) => toQuestionDto(q, answerCounts.get(q.id) ?? 0)),
    );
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

    const compQuestions = await this.deps.questions.listByCompetency(tenantId, existing.id);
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

    const trimmedPrompt = input.prompt.trim();
    const duplicate = await this.deps.questions.findByPrompt(tenantId, competency.id, trimmedPrompt);
    if (duplicate) {
      throw new ConflictError('Ya existe una pregunta idéntica dentro de esta competencia.');
    }

    const storageType = toStorageQuestionType(input.type);
    const scaleMin = storageType === 'RATING' ? (input.scaleMin ?? 1) : 1;
    const scaleMax = storageType === 'RATING' ? (input.scaleMax ?? 7) : 7;
    if (storageType === 'RATING') {
      validateScaleRange(scaleMin, scaleMax);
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
      prompt: trimmedPrompt,
      type: storageType,
      scaleMin,
      scaleMax,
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

    if (targetStorageType === 'RATING') {
      validateScaleRange(targetScaleMin, targetScaleMax);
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
      ...(nextPrompt !== undefined ? { prompt: nextPrompt } : {}),
      ...(input.type !== undefined ? { type: targetStorageType } : {}),
      ...(targetStorageType === 'RATING' ? { scaleMin: targetScaleMin, scaleMax: targetScaleMax } : {}),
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
  ): Promise<{ readonly competenciesCreated: number; readonly questionsCreated: number }> {
    const competencyIdByKey = new Map<StandardCompetencyKey, string>();
    let competenciesCreated = 0;
    let questionsCreated = 0;

    for (const compSpec of STANDARD_COMPETENCIES) {
      const existing = await this.deps.competencies.findByName(tenantId, compSpec.name);
      if (existing) {
        competencyIdByKey.set(compSpec.key, existing.id);
      } else {
        const created = await this.deps.competencies.create({
          id: this.deps.idGenerator.newId(),
          tenantId,
          name: compSpec.name,
          description: compSpec.description,
          displayOrder: compSpec.displayOrder,
          now,
        });
        competencyIdByKey.set(compSpec.key, created.id);
        competenciesCreated += 1;
      }
    }

    for (const qSpec of STANDARD_QUESTIONS) {
      const competencyId = competencyIdByKey.get(qSpec.competencyKey);
      if (!competencyId) continue;
      const existing = await this.deps.questions.findByPrompt(tenantId, competencyId, qSpec.prompt);
      if (!existing) {
        await this.deps.questions.create({
          id: this.deps.idGenerator.newId(),
          tenantId,
          competencyId,
          prompt: qSpec.prompt,
          type: qSpec.type,
          scaleMin: qSpec.scaleMin,
          scaleMax: qSpec.scaleMax,
          isRequired: qSpec.isRequired,
          displayOrder: qSpec.displayOrder,
          now,
        });
        questionsCreated += 1;
      }
    }

    return { competenciesCreated, questionsCreated };
  }
}
