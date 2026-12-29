import { AUTH } from '../../shared/constants';
import type { Answer, Assignment, Question } from '../../shared/entities';
import { resolveProjectScaleLabels } from '../../shared/scale-labels';
import type {
  AssignmentRelationship,
  AssignmentStatus,
  ProjectStatus,
  QuestionType,
  ScaleLabels,
  UserRole,
} from '../../shared/types';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../errors';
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

export interface EvaluationServiceDeps {
  readonly projects: IProjectRepository;
  readonly competencies: ICompetencyRepository;
  readonly behaviors: IBehaviorRepository;
  readonly questions: IQuestionRepository;
  readonly assignments: IAssignmentRepository;
  readonly answers: IAnswerRepository;
  readonly users: IUserRepository;
  readonly auditLogs: IAuditLogRepository;
  readonly clock: IClock;
  readonly idGenerator: IIdGenerator;
}

export interface EvaluationQuestionView {
  readonly id: string;
  readonly competencyId: string;
  readonly behaviorId: string | null;
  readonly behaviorName: string | null;
  readonly prompt: string;
  readonly type: QuestionType;
  readonly scaleMin: number;
  readonly scaleMax: number;
  readonly targetScore: number | null;
  readonly isRequired: boolean;
  readonly displayOrder: number;
}

export interface EvaluationCompetencyView {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly displayOrder: number;
  readonly questions: readonly EvaluationQuestionView[];
}

export interface EvaluationAnswerView {
  readonly questionId: string;
  readonly ratingValue: number | null;
  readonly textValue: string | null;
  readonly updatedAt: number;
}

export interface EvaluatorAssignmentView {
  readonly id: string;
  readonly projectId: string;
  readonly evaluatee: {
    readonly id: string;
    readonly name: string;
    readonly email: string;
    readonly role: UserRole;
  };
  readonly relationship: AssignmentRelationship;
  readonly status: AssignmentStatus;
  readonly completedAt: number | null;
  readonly progress: {
    readonly answeredCount: number;
    readonly totalQuestions: number;
    readonly requiredAnsweredCount: number;
    readonly requiredQuestions: number;
  };
  readonly answers: readonly EvaluationAnswerView[];
}

export interface EvaluatorProjectView {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly status: ProjectStatus;
  readonly scaleLabels: ScaleLabels | null;
  readonly startsAt: number | null;
  readonly endsAt: number | null;
  readonly competencies: readonly EvaluationCompetencyView[];
  readonly assignments: readonly EvaluatorAssignmentView[];
}

export interface EvaluatorPortalPayload {
  readonly competencies: readonly EvaluationCompetencyView[];
  readonly projects: readonly EvaluatorProjectView[];
}

export interface DraftAnswerInput {
  readonly questionId: string;
  readonly ratingValue?: number | null | undefined;
  readonly textValue?: string | null | undefined;
}

export interface SaveDraftResult {
  readonly assignmentId: string;
  readonly savedCount: number;
  readonly answers: readonly EvaluationAnswerView[];
}

export interface SubmitAssignmentResult {
  readonly assignmentId: string;
  readonly status: 'COMPLETED';
  readonly completedAt: number;
}

function isAnswerComplete(question: Question, answer: Answer | undefined): boolean {
  if (!answer) return false;
  if (question.type === 'RATING') {
    return (
      answer.ratingValue !== null &&
      Number.isInteger(answer.ratingValue) &&
      answer.ratingValue >= question.scaleMin &&
      answer.ratingValue <= question.scaleMax
    );
  }
  return answer.textValue !== null && answer.textValue.trim().length > 0;
}

/**
 * Pure domain service for the Dual-View Evaluator Portal (BACK-03, SCALE-01).
 * Enforces Zero-Trust Multi-Tenant isolation and ownership (`evaluatorId === authUser.id`).
 */
export class EvaluationService {
  private readonly deps: EvaluationServiceDeps;

  constructor(deps: EvaluationServiceDeps) {
    this.deps = deps;
  }

  async getMyEvaluations(tenantId: string, evaluatorId: string): Promise<EvaluatorPortalPayload> {
    const [allProjects, myAssignments] = await Promise.all([
      this.deps.projects.listByTenant(tenantId),
      this.deps.assignments.listByEvaluator(tenantId, evaluatorId),
    ]);

    const activeProjects = allProjects.filter((p) => p.status === 'ACTIVE');
    const activeProjectIds = new Set(activeProjects.map((p) => p.id));
    const visibleAssignments = myAssignments.filter((a) => activeProjectIds.has(a.projectId));

    const evaluateeIds = visibleAssignments.map((a) => a.evaluateeId);
    const assignmentIds = visibleAssignments.map((a) => a.id);

    const [evaluatees, existingAnswers] = await Promise.all([
      this.deps.users.findByIds(tenantId, evaluateeIds),
      this.deps.answers.listByAssignmentIds(tenantId, assignmentIds),
    ]);

    const evaluateeMap = new Map(evaluatees.map((u) => [u.id, u]));
    const answersByAssignment = new Map<string, Answer[]>();
    for (const ans of existingAnswers) {
      const list = answersByAssignment.get(ans.assignmentId) ?? [];
      list.push(ans);
      answersByAssignment.set(ans.assignmentId, list);
    }

    const projectsWithAssignments = activeProjects.filter((p) =>
      visibleAssignments.some((a) => a.projectId === p.id),
    );

    const projectViews: EvaluatorProjectView[] = [];
    const fallbackCompetencies = await this.loadProjectCompetencyViews(
      tenantId,
      projectsWithAssignments[0]?.id ?? null,
    );

    for (const project of projectsWithAssignments) {
      const { competencyViews, questions } = await this.loadProjectCompetencyViews(tenantId, project.id);
      const requiredQuestions = questions.filter((q) => q.isRequired);
      const projectAssignments = visibleAssignments.filter((a) => a.projectId === project.id);

      const assignmentViews: EvaluatorAssignmentView[] = [];
      for (const asgn of projectAssignments) {
        const evaluatee = evaluateeMap.get(asgn.evaluateeId);
        if (!evaluatee) continue;

        const asgnAnswers = answersByAssignment.get(asgn.id) ?? [];
        const answerByQuestion = new Map(asgnAnswers.map((a) => [a.questionId, a]));

        let answeredCount = 0;
        let requiredAnsweredCount = 0;
        for (const q of questions) {
          if (isAnswerComplete(q, answerByQuestion.get(q.id))) {
            answeredCount += 1;
            if (q.isRequired) requiredAnsweredCount += 1;
          }
        }

        assignmentViews.push({
          id: asgn.id,
          projectId: asgn.projectId,
          evaluatee: {
            id: evaluatee.id,
            name: evaluatee.name,
            email: evaluatee.email,
            role: evaluatee.role,
          },
          relationship: asgn.relationship,
          status: asgn.status,
          completedAt: asgn.completedAt,
          progress: {
            answeredCount,
            totalQuestions: questions.length,
            requiredAnsweredCount,
            requiredQuestions: requiredQuestions.length,
          },
          answers: asgnAnswers.map((a) => ({
            questionId: a.questionId,
            ratingValue: a.ratingValue,
            textValue: a.textValue,
            updatedAt: a.updatedAt,
          })),
        });
      }

      if (assignmentViews.length > 0) {
        projectViews.push({
          id: project.id,
          name: project.name,
          description: project.description,
          status: project.status,
          scaleLabels: resolveProjectScaleLabels(project.scaleLabelsJson),
          startsAt: project.startsAt,
          endsAt: project.endsAt,
          competencies: competencyViews,
          assignments: assignmentViews,
        });
      }
    }

    return {
      competencies: projectViews[0]?.competencies ?? fallbackCompetencies.competencyViews,
      projects: projectViews,
    };
  }

  async saveDraftAnswers(
    tenantId: string,
    evaluatorId: string,
    assignmentId: string,
    items: readonly DraftAnswerInput[],
  ): Promise<SaveDraftResult> {
    if (items.length === 0) {
      throw new ValidationError('Debes enviar al menos una respuesta para guardar.');
    }

    const assignment = await this.requireOwnedPendingAssignment(tenantId, evaluatorId, assignmentId);
    const { questions: projectQuestions } = await this.loadProjectCompetencyViews(
      tenantId,
      assignment.projectId,
    );
    const questionMap = new Map(projectQuestions.map((q) => [q.id, q]));
    const now = this.deps.clock.now();

    const validated: {
      readonly questionId: string;
      readonly ratingValue: number | null;
      readonly textValue: string | null;
    }[] = [];

    for (const item of items) {
      const question = questionMap.get(item.questionId);
      if (!question) {
        throw new ValidationError('Una o más preguntas no pertenecen a tu organización.', {
          questionId: item.questionId,
        });
      }

      if (question.type === 'RATING') {
        const rating = item.ratingValue ?? null;
        if (rating !== null) {
          if (!Number.isInteger(rating) || rating < question.scaleMin || rating > question.scaleMax) {
            throw new ValidationError(
              `La calificación debe ser un entero entre ${String(question.scaleMin)} y ${String(question.scaleMax)}.`,
              { questionId: question.id },
            );
          }
        }
        validated.push({ questionId: question.id, ratingValue: rating, textValue: null });
      } else {
        const rawText = item.textValue ?? null;
        const normalizedText = rawText === null ? null : rawText.trim();
        if (normalizedText !== null && normalizedText.length > AUTH.openAnswerMaxLength) {
          throw new ValidationError(
            `La respuesta abierta excede el máximo de ${String(AUTH.openAnswerMaxLength)} caracteres.`,
            { questionId: question.id },
          );
        }
        validated.push({
          questionId: question.id,
          ratingValue: null,
          textValue: normalizedText === '' ? null : normalizedText,
        });
      }
    }

    for (const entry of validated) {
      await this.deps.answers.upsert({
        id: this.deps.idGenerator.newId(),
        tenantId,
        assignmentId: assignment.id,
        questionId: entry.questionId,
        ratingValue: entry.ratingValue,
        textValue: entry.textValue,
        now,
      });
    }

    const allAnswers = await this.deps.answers.listByAssignment(tenantId, assignment.id);
    return {
      assignmentId: assignment.id,
      savedCount: validated.length,
      answers: allAnswers.map((a) => ({
        questionId: a.questionId,
        ratingValue: a.ratingValue,
        textValue: a.textValue,
        updatedAt: a.updatedAt,
      })),
    };
  }

  async submitAssignment(
    tenantId: string,
    evaluatorId: string,
    assignmentId: string,
    requestId?: string,
  ): Promise<SubmitAssignmentResult> {
    const assignment = await this.requireOwnedPendingAssignment(tenantId, evaluatorId, assignmentId);
    const [{ questions: projectQuestions }, existingAnswers] = await Promise.all([
      this.loadProjectCompetencyViews(tenantId, assignment.projectId),
      this.deps.answers.listByAssignment(tenantId, assignment.id),
    ]);

    const answerByQuestion = new Map(existingAnswers.map((a) => [a.questionId, a]));
    const missingQuestionIds = projectQuestions
      .filter((q) => q.isRequired && !isAnswerComplete(q, answerByQuestion.get(q.id)))
      .map((q) => q.id);

    if (missingQuestionIds.length > 0) {
      throw new ValidationError('Faltan preguntas obligatorias por responder antes de enviar.', {
        missingQuestionIds,
      });
    }

    const now = this.deps.clock.now();
    const updated = await this.deps.assignments.markCompleted(tenantId, assignment.id, now);
    if (!updated) {
      throw new NotFoundError('La asignación no existe.');
    }

    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId,
      actorUserId: evaluatorId,
      action: 'ASSIGNMENT_SUBMITTED',
      resourceType: 'assignment',
      resourceId: assignment.id,
      metadataJson: JSON.stringify({
        projectId: assignment.projectId,
        answeredCount: existingAnswers.length,
      }),
      requestId: requestId ?? null,
      now,
    });

    return {
      assignmentId: updated.id,
      status: 'COMPLETED',
      completedAt: now,
    };
  }

  private async loadProjectCompetencyViews(
    tenantId: string,
    projectId: string | null,
  ): Promise<{
    readonly competencyViews: readonly EvaluationCompetencyView[];
    readonly questions: readonly Question[];
  }> {
    const competencies = projectId
      ? await this.deps.competencies.listForProject(tenantId, projectId)
      : await this.deps.competencies.listByTenant(tenantId);
    const competencyIds = competencies.map((c) => c.id);
    const [behaviors, questions] = await Promise.all([
      this.deps.behaviors.listByCompetencyIds(tenantId, competencyIds),
      this.deps.questions.listByCompetencyIds(tenantId, competencyIds),
    ]);

    const behaviorById = new Map(behaviors.map((b) => [b.id, b]));
    const questionsByCompetency = new Map<string, EvaluationQuestionView[]>();
    for (const q of questions) {
      const list = questionsByCompetency.get(q.competencyId) ?? [];
      list.push({
        id: q.id,
        competencyId: q.competencyId,
        behaviorId: q.behaviorId,
        behaviorName: q.behaviorId ? (behaviorById.get(q.behaviorId)?.name ?? null) : null,
        prompt: q.prompt,
        type: q.type,
        scaleMin: q.scaleMin,
        scaleMax: q.scaleMax,
        targetScore: q.targetScore,
        isRequired: q.isRequired,
        displayOrder: q.displayOrder,
      });
      questionsByCompetency.set(q.competencyId, list);
    }

    const competencyViews: EvaluationCompetencyView[] = competencies.map((comp) => ({
      id: comp.id,
      name: comp.name,
      description: comp.description,
      displayOrder: comp.displayOrder,
      questions: questionsByCompetency.get(comp.id) ?? [],
    }));

    return { competencyViews, questions };
  }

  private async requireOwnedPendingAssignment(
    tenantId: string,
    evaluatorId: string,
    assignmentId: string,
  ): Promise<Assignment> {
    const assignment = await this.deps.assignments.findById(tenantId, assignmentId);
    if (!assignment) {
      throw new NotFoundError('La asignación solicitada no existe.');
    }
    if (assignment.evaluatorId !== evaluatorId) {
      throw new ForbiddenError('No tienes permisos para modificar esta evaluación.');
    }
    if (assignment.status === 'COMPLETED') {
      throw new ConflictError('Esta evaluación ya fue enviada y no puede modificarse.');
    }
    const project = await this.deps.projects.findById(tenantId, assignment.projectId);
    if (!project) {
      throw new NotFoundError('El proyecto asociado a esta evaluación no existe.');
    }
    if (project.status === 'CLOSED') {
      throw new ConflictError('Este proyecto está cerrado y ya no admite nuevas respuestas.');
    }
    if (project.status !== 'ACTIVE') {
      throw new ConflictError('Este proyecto aún no está activo para recibir respuestas.');
    }
    return assignment;
  }
}
