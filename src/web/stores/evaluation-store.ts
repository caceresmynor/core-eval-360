import { create } from 'zustand';

import type {
  DraftAnswerPayload,
  EvaluationCompetencyDto,
  EvaluationQuestionDto,
  EvaluatorAssignmentDto,
  EvaluatorPortalDto,
  EvaluatorProjectDto,
} from '../lib/api-types';

export type EvaluationViewMode = 'matrix' | 'individual';
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface DraftAnswerValue {
  readonly ratingValue: number | null;
  readonly textValue: string | null;
}

export interface AssignmentProgress {
  readonly answeredCount: number;
  readonly totalQuestions: number;
  readonly requiredAnsweredCount: number;
  readonly requiredQuestions: number;
}

export function answerKey(assignmentId: string, questionId: string): string {
  return `${assignmentId}:${questionId}`;
}

export function isDraftAnswerComplete(
  question: EvaluationQuestionDto,
  answer: DraftAnswerValue | undefined,
): boolean {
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

export function computeAssignmentProgress(
  questions: readonly EvaluationQuestionDto[],
  answers: ReadonlyMap<string, DraftAnswerValue>,
  assignmentId: string,
): AssignmentProgress {
  let answeredCount = 0;
  let requiredAnsweredCount = 0;
  let requiredQuestions = 0;

  for (const q of questions) {
    if (q.isRequired) requiredQuestions += 1;
    const ans = answers.get(answerKey(assignmentId, q.id));
    if (isDraftAnswerComplete(q, ans)) {
      answeredCount += 1;
      if (q.isRequired) requiredAnsweredCount += 1;
    }
  }

  return {
    answeredCount,
    totalQuestions: questions.length,
    requiredAnsweredCount,
    requiredQuestions,
  };
}

export function computeMissingRequiredIds(
  questions: readonly EvaluationQuestionDto[],
  answers: ReadonlyMap<string, DraftAnswerValue>,
  assignmentId: string,
): readonly string[] {
  const missing: string[] = [];
  for (const q of questions) {
    if (!q.isRequired) continue;
    const ans = answers.get(answerKey(assignmentId, q.id));
    if (!isDraftAnswerComplete(q, ans)) {
      missing.push(q.id);
    }
  }
  return missing;
}

export interface EvaluationStoreState {
  readonly hydrated: boolean;
  readonly competencies: readonly EvaluationCompetencyDto[];
  readonly questions: readonly EvaluationQuestionDto[];
  readonly projects: readonly EvaluatorProjectDto[];
  readonly answers: ReadonlyMap<string, DraftAnswerValue>;
  readonly viewMode: EvaluationViewMode;
  readonly selectedProjectId: string | null;
  readonly selectedAssignmentId: string | null;
  readonly dirtyAssignments: ReadonlySet<string>;
  readonly saveStatus: SaveStatus;
  readonly saveError: string | null;
  readonly missingByAssignment: ReadonlyMap<string, readonly string[]>;

  readonly hydrate: (payload: EvaluatorPortalDto) => void;
  readonly reset: () => void;
  readonly setViewMode: (mode: EvaluationViewMode) => void;
  readonly selectProject: (projectId: string) => void;
  readonly selectAssignment: (assignmentId: string) => void;
  readonly setRating: (assignmentId: string, questionId: string, ratingValue: number | null) => void;
  readonly setText: (assignmentId: string, questionId: string, textValue: string) => void;
  readonly setSaveStatus: (status: SaveStatus, error?: string | null) => void;
  readonly markSaved: (assignmentId: string) => void;
  readonly setMissingHighlight: (assignmentId: string, missingIds: readonly string[]) => void;
  readonly markCompleted: (assignmentId: string, completedAt: number) => void;
  readonly getDirtyPayload: (assignmentId: string) => readonly DraftAnswerPayload[];
  readonly findAssignment: (assignmentId: string) => EvaluatorAssignmentDto | undefined;
}

function findAssignmentInProjects(
  projects: readonly EvaluatorProjectDto[],
  assignmentId: string,
): EvaluatorAssignmentDto | undefined {
  for (const project of projects) {
    const found = project.assignments.find((a) => a.id === assignmentId);
    if (found) return found;
  }
  return undefined;
}

const initialState = {
  hydrated: false,
  competencies: [] as readonly EvaluationCompetencyDto[],
  questions: [] as readonly EvaluationQuestionDto[],
  projects: [] as readonly EvaluatorProjectDto[],
  answers: new Map<string, DraftAnswerValue>() as ReadonlyMap<string, DraftAnswerValue>,
  viewMode: 'matrix' as EvaluationViewMode,
  selectedProjectId: null as string | null,
  selectedAssignmentId: null as string | null,
  dirtyAssignments: new Set<string>() as ReadonlySet<string>,
  saveStatus: 'idle' as SaveStatus,
  saveError: null as string | null,
  missingByAssignment: new Map<string, readonly string[]>() as ReadonlyMap<string, readonly string[]>,
};

export function createEvaluationStore() {
  return create<EvaluationStoreState>((set, get) => ({
    ...initialState,

    hydrate(payload) {
      const questions = payload.competencies.flatMap((c) => c.questions);
      const nextAnswers = new Map<string, DraftAnswerValue>();

      for (const project of payload.projects) {
        for (const asgn of project.assignments) {
          for (const ans of asgn.answers) {
            nextAnswers.set(answerKey(asgn.id, ans.questionId), {
              ratingValue: ans.ratingValue,
              textValue: ans.textValue,
            });
          }
        }
      }

      const prevProjectId = get().selectedProjectId;
      const activeProject =
        payload.projects.find((p) => p.id === prevProjectId) ?? payload.projects[0] ?? null;

      const prevAssignmentId = get().selectedAssignmentId;
      const activeAssignment =
        activeProject?.assignments.find((a) => a.id === prevAssignmentId) ??
        activeProject?.assignments.find((a) => a.status === 'PENDING') ??
        activeProject?.assignments[0] ??
        null;

      set({
        hydrated: true,
        competencies: payload.competencies,
        questions,
        projects: payload.projects,
        answers: nextAnswers,
        selectedProjectId: activeProject?.id ?? null,
        selectedAssignmentId: activeAssignment?.id ?? null,
        dirtyAssignments: new Set<string>(),
        saveStatus: 'idle',
        saveError: null,
        missingByAssignment: new Map<string, readonly string[]>(),
      });
    },

    reset() {
      set({
        ...initialState,
        answers: new Map<string, DraftAnswerValue>(),
        dirtyAssignments: new Set<string>(),
        missingByAssignment: new Map<string, readonly string[]>(),
      });
    },

    setViewMode(mode) {
      set({ viewMode: mode });
    },

    selectProject(projectId) {
      const project = get().projects.find((p) => p.id === projectId);
      if (!project) return;
      const nextAssignment =
        project.assignments.find((a) => a.status === 'PENDING') ?? project.assignments[0] ?? null;
      set({
        selectedProjectId: project.id,
        selectedAssignmentId: nextAssignment?.id ?? null,
      });
    },

    selectAssignment(assignmentId) {
      set({ selectedAssignmentId: assignmentId });
    },

    setRating(assignmentId, questionId, ratingValue) {
      const state = get();
      const assignment = findAssignmentInProjects(state.projects, assignmentId);
      if (!assignment || assignment.status === 'COMPLETED') return;

      const nextAnswers = new Map(state.answers);
      nextAnswers.set(answerKey(assignmentId, questionId), {
        ratingValue,
        textValue: null,
      });

      const nextDirty = new Set(state.dirtyAssignments);
      nextDirty.add(assignmentId);

      const nextMissing = new Map(state.missingByAssignment);
      const currentMissing = nextMissing.get(assignmentId);
      if (currentMissing && ratingValue !== null) {
        nextMissing.set(
          assignmentId,
          currentMissing.filter((id) => id !== questionId),
        );
      }

      set({
        answers: nextAnswers,
        dirtyAssignments: nextDirty,
        saveStatus: 'idle',
        saveError: null,
        missingByAssignment: nextMissing,
      });
    },

    setText(assignmentId, questionId, textValue) {
      const state = get();
      const assignment = findAssignmentInProjects(state.projects, assignmentId);
      if (!assignment || assignment.status === 'COMPLETED') return;

      const nextAnswers = new Map(state.answers);
      nextAnswers.set(answerKey(assignmentId, questionId), {
        ratingValue: null,
        textValue,
      });

      const nextDirty = new Set(state.dirtyAssignments);
      nextDirty.add(assignmentId);

      const nextMissing = new Map(state.missingByAssignment);
      const currentMissing = nextMissing.get(assignmentId);
      if (currentMissing && textValue.trim().length > 0) {
        nextMissing.set(
          assignmentId,
          currentMissing.filter((id) => id !== questionId),
        );
      }

      set({
        answers: nextAnswers,
        dirtyAssignments: nextDirty,
        saveStatus: 'idle',
        saveError: null,
        missingByAssignment: nextMissing,
      });
    },

    setSaveStatus(status, error = null) {
      set({ saveStatus: status, saveError: error });
    },

    markSaved(assignmentId) {
      const nextDirty = new Set(get().dirtyAssignments);
      nextDirty.delete(assignmentId);
      set({
        dirtyAssignments: nextDirty,
        saveStatus: nextDirty.size === 0 ? 'saved' : 'saving',
        saveError: null,
      });
    },

    setMissingHighlight(assignmentId, missingIds) {
      const nextMissing = new Map(get().missingByAssignment);
      nextMissing.set(assignmentId, missingIds);
      set({ missingByAssignment: nextMissing });
    },

    markCompleted(assignmentId, completedAt) {
      const state = get();
      const nextProjects = state.projects.map((project) => ({
        ...project,
        assignments: project.assignments.map((asgn) =>
          asgn.id === assignmentId ? { ...asgn, status: 'COMPLETED' as const, completedAt } : asgn,
        ),
      }));

      const nextDirty = new Set(state.dirtyAssignments);
      nextDirty.delete(assignmentId);

      const nextMissing = new Map(state.missingByAssignment);
      nextMissing.delete(assignmentId);

      set({
        projects: nextProjects,
        dirtyAssignments: nextDirty,
        missingByAssignment: nextMissing,
        saveStatus: 'saved',
        saveError: null,
      });
    },

    getDirtyPayload(assignmentId) {
      const state = get();
      const items: DraftAnswerPayload[] = [];
      for (const q of state.questions) {
        const entry = state.answers.get(answerKey(assignmentId, q.id));
        if (!entry) continue;
        if (q.type === 'RATING') {
          items.push({ questionId: q.id, ratingValue: entry.ratingValue });
        } else {
          items.push({ questionId: q.id, textValue: entry.textValue });
        }
      }
      return items;
    },

    findAssignment(assignmentId) {
      return findAssignmentInProjects(get().projects, assignmentId);
    },
  }));
}

export const useEvaluationStore = createEvaluationStore();
