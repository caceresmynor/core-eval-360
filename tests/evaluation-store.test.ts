import { describe, expect, it } from 'vitest';

import type { EvaluatorPortalDto } from '../src/web/lib/api-types';
import {
  answerKey,
  computeAssignmentProgress,
  computeMissingRequiredIds,
  createEvaluationStore,
} from '../src/web/stores/evaluation-store';

function samplePortalPayload(): EvaluatorPortalDto {
  return {
    competencies: [
      {
        id: 'comp-1',
        name: 'Liderazgo Colaborativo',
        description: null,
        displayOrder: 1,
        questions: [
          {
            id: 'q-1',
            competencyId: 'comp-1',
            prompt: 'Promueve la colaboración.',
            type: 'RATING',
            scaleMin: 1,
            scaleMax: 7,
            isRequired: true,
            displayOrder: 1,
          },
          {
            id: 'q-2',
            competencyId: 'comp-1',
            prompt: 'Delega con claridad.',
            type: 'RATING',
            scaleMin: 1,
            scaleMax: 7,
            isRequired: true,
            displayOrder: 2,
          },
        ],
      },
      {
        id: 'comp-2',
        name: 'Comunicación Efectiva',
        description: null,
        displayOrder: 2,
        questions: [
          {
            id: 'q-3',
            competencyId: 'comp-2',
            prompt: 'Comentarios abiertos.',
            type: 'OPEN',
            scaleMin: 1,
            scaleMax: 7,
            isRequired: true,
            displayOrder: 3,
          },
        ],
      },
    ],
    projects: [
      {
        id: 'proj-1',
        name: 'Evaluación Anual 360° 2026',
        description: null,
        status: 'ACTIVE',
        startsAt: null,
        endsAt: null,
        assignments: [
          {
            id: 'asgn-1',
            projectId: 'proj-1',
            evaluatee: {
              id: 'u-2',
              name: 'Diego Ingeniería',
              email: 'employee2@demo.example',
              role: 'EMPLOYEE',
            },
            relationship: 'PEER',
            status: 'PENDING',
            completedAt: null,
            progress: {
              answeredCount: 1,
              totalQuestions: 3,
              requiredAnsweredCount: 1,
              requiredQuestions: 3,
            },
            answers: [{ questionId: 'q-1', ratingValue: 6, textValue: null, updatedAt: 1000 }],
          },
          {
            id: 'asgn-2',
            projectId: 'proj-1',
            evaluatee: {
              id: 'u-3',
              name: 'Carlos Dirección',
              email: 'manager@demo.example',
              role: 'MANAGER',
            },
            relationship: 'DIRECT_REPORT',
            status: 'PENDING',
            completedAt: null,
            progress: {
              answeredCount: 0,
              totalQuestions: 3,
              requiredAnsweredCount: 0,
              requiredQuestions: 3,
            },
            answers: [],
          },
        ],
      },
    ],
  };
}

describe('FRONT-02: evaluation-store (Dual View Matrix <-> Individual)', () => {
  it('hydrates competencies, projects, existing answers and active selection from /api/me/evaluations', () => {
    const store = createEvaluationStore();
    store.getState().hydrate(samplePortalPayload());

    const state = store.getState();
    expect(state.hydrated).toBe(true);
    expect(state.competencies).toHaveLength(2);
    expect(state.questions).toHaveLength(3);
    expect(state.selectedProjectId).toBe('proj-1');
    expect(state.selectedAssignmentId).toBe('asgn-1');
    expect(state.answers.get(answerKey('asgn-1', 'q-1'))).toEqual({ ratingValue: 6, textValue: null });
    expect(state.dirtyAssignments.size).toBe(0);
  });

  it('preserves unsaved draft edits intact when toggling matrix <-> individual', () => {
    const store = createEvaluationStore();
    store.getState().hydrate(samplePortalPayload());

    expect(store.getState().viewMode).toBe('matrix');

    // Edit in matrix mode
    store.getState().setRating('asgn-1', 'q-2', 7);
    store.getState().setText('asgn-1', 'q-3', 'Gran trabajo en equipo.');

    // Toggle to individual mode
    store.getState().setViewMode('individual');
    expect(store.getState().viewMode).toBe('individual');
    expect(store.getState().answers.get(answerKey('asgn-1', 'q-2'))?.ratingValue).toBe(7);
    expect(store.getState().answers.get(answerKey('asgn-1', 'q-3'))?.textValue).toBe(
      'Gran trabajo en equipo.',
    );
    expect(store.getState().dirtyAssignments.has('asgn-1')).toBe(true);

    // Edit another assignment in individual mode and toggle back to matrix
    store.getState().selectAssignment('asgn-2');
    store.getState().setRating('asgn-2', 'q-1', 5);
    store.getState().setViewMode('matrix');

    expect(store.getState().answers.get(answerKey('asgn-1', 'q-2'))?.ratingValue).toBe(7);
    expect(store.getState().answers.get(answerKey('asgn-2', 'q-1'))?.ratingValue).toBe(5);
    expect(store.getState().dirtyAssignments.size).toBe(2);
  });

  it('computes progress and detects missing required questions accurately', () => {
    const store = createEvaluationStore();
    store.getState().hydrate(samplePortalPayload());

    let state = store.getState();
    expect(computeAssignmentProgress(state.questions, state.answers, 'asgn-1')).toEqual({
      answeredCount: 1,
      totalQuestions: 3,
      requiredAnsweredCount: 1,
      requiredQuestions: 3,
    });
    expect(computeMissingRequiredIds(state.questions, state.answers, 'asgn-1')).toEqual(['q-2', 'q-3']);

    // Whitespace-only open answer still counts as missing
    store.getState().setRating('asgn-1', 'q-2', 5);
    store.getState().setText('asgn-1', 'q-3', '   ');
    state = store.getState();
    expect(computeMissingRequiredIds(state.questions, state.answers, 'asgn-1')).toEqual(['q-3']);

    // Completing open answer clears missing list
    store.getState().setText('asgn-1', 'q-3', 'Comunicación clara y oportuna.');
    state = store.getState();
    expect(computeMissingRequiredIds(state.questions, state.answers, 'asgn-1')).toEqual([]);
    expect(computeAssignmentProgress(state.questions, state.answers, 'asgn-1')).toEqual({
      answeredCount: 3,
      totalQuestions: 3,
      requiredAnsweredCount: 3,
      requiredQuestions: 3,
    });
  });

  it('transitions assignment to COMPLETED and blocks subsequent edits in the store', () => {
    const store = createEvaluationStore();
    store.getState().hydrate(samplePortalPayload());

    store.getState().setRating('asgn-1', 'q-2', 7);
    store.getState().setText('asgn-1', 'q-3', 'Respuesta final.');
    store.getState().markCompleted('asgn-1', 999_999);

    const completed = store.getState().findAssignment('asgn-1');
    expect(completed?.status).toBe('COMPLETED');
    expect(completed?.completedAt).toBe(999_999);
    expect(store.getState().dirtyAssignments.has('asgn-1')).toBe(false);

    // Subsequent edits on COMPLETED assignment MUST be ignored
    store.getState().setRating('asgn-1', 'q-2', 1);
    store.getState().setText('asgn-1', 'q-3', 'Intento de sobrescritura');

    expect(store.getState().answers.get(answerKey('asgn-1', 'q-2'))?.ratingValue).toBe(7);
    expect(store.getState().answers.get(answerKey('asgn-1', 'q-3'))?.textValue).toBe('Respuesta final.');
    expect(store.getState().dirtyAssignments.has('asgn-1')).toBe(false);
  });
});
