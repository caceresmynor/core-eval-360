import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  GitBranch,
  Layers,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Target,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';

import type { QuestionnaireQuestionType } from '../../../shared/types';
import { es } from '../../i18n/es';
import {
  ApiClientError,
  apiClient,
  type AdminProjectSummaryDto,
  type QuestionnaireCompetencyDto,
  type QuestionnaireQuestionDto,
} from '../../lib/api-client';
import type { QuestionnaireBehaviorDto } from '../../lib/api-types';

interface CompetencyFormState {
  readonly mode: 'create' | 'edit';
  readonly competencyId?: string;
  readonly name: string;
  readonly description: string;
}

interface BehaviorFormState {
  readonly mode: 'create' | 'edit';
  readonly competencyId: string;
  readonly behaviorId?: string;
  readonly name: string;
  readonly description: string;
}

interface QuestionFormState {
  readonly mode: 'create' | 'edit';
  readonly competencyId: string;
  readonly questionId?: string;
  readonly hasAnswers: boolean;
  readonly prompt: string;
  readonly type: QuestionnaireQuestionType;
  readonly scaleMax: 5 | 7;
  readonly behaviorId: string;
  readonly targetScore: string;
  readonly required: boolean;
}

function parseOptionalTargetScore(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function AdminQuestionnaireSection() {
  const qc = useQueryClient();
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [collapsedIds, setCollapsedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [competencyForm, setCompetencyForm] = useState<CompetencyFormState | null>(null);
  const [behaviorForm, setBehaviorForm] = useState<BehaviorFormState | null>(null);
  const [questionForm, setQuestionForm] = useState<QuestionFormState | null>(null);
  const [feedback, setFeedback] = useState<{
    readonly type: 'success' | 'error';
    readonly message: string;
  } | null>(null);

  const projectsQuery = useQuery({
    queryKey: ['admin-projects'],
    queryFn: () => apiClient.fetchAdminProjects(),
    staleTime: 15_000,
  });

  const projects: readonly AdminProjectSummaryDto[] = useMemo(
    () => projectsQuery.data?.projects ?? [],
    [projectsQuery.data],
  );

  const effectiveProjectId = useMemo(() => {
    if (selectedProjectId && projects.some((p) => p.id === selectedProjectId)) {
      return selectedProjectId;
    }
    return projects.at(0)?.id ?? null;
  }, [projects, selectedProjectId]);

  const questionnaireQuery = useQuery({
    queryKey: ['admin-questionnaire', effectiveProjectId],
    queryFn: () => {
      if (!effectiveProjectId) {
        return Promise.reject(new Error('No project selected'));
      }
      return apiClient.fetchProjectQuestionnaire(effectiveProjectId);
    },
    enabled: Boolean(effectiveProjectId),
    staleTime: 15_000,
  });

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ['admin-questionnaire'] });
    void qc.invalidateQueries({ queryKey: ['my-evaluations'] });
    void qc.invalidateQueries({ queryKey: ['admin-project-report'] });
    void qc.invalidateQueries({ queryKey: ['admin-individual-report'] });
  };

  const saveCompetencyMutation = useMutation({
    mutationFn: async (form: CompetencyFormState) => {
      if (!effectiveProjectId) throw new Error('Proyecto no seleccionado');
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
      };
      if (form.mode === 'create') {
        return apiClient.createCompetency(effectiveProjectId, payload);
      }
      if (!form.competencyId) throw new Error('Competencia no seleccionada');
      return apiClient.updateCompetency(effectiveProjectId, form.competencyId, payload);
    },
    onSuccess: (_data, form) => {
      setCompetencyForm(null);
      setFeedback({
        type: 'success',
        message:
          form.mode === 'create'
            ? es.admin.questionnaire.feedbackCreatedCompetency
            : es.admin.questionnaire.feedbackUpdatedCompetency,
      });
      invalidateAll();
    },
    onError: (error) => {
      setFeedback({
        type: 'error',
        message: error instanceof ApiClientError ? error.message : es.admin.questionnaire.actionError,
      });
    },
  });

  const deleteCompetencyMutation = useMutation({
    mutationFn: async (competencyId: string) => {
      if (!effectiveProjectId) throw new Error('Proyecto no seleccionado');
      return apiClient.deleteCompetency(effectiveProjectId, competencyId);
    },
    onSuccess: () => {
      setFeedback({ type: 'success', message: es.admin.questionnaire.feedbackDeletedCompetency });
      invalidateAll();
    },
    onError: (error) => {
      setFeedback({
        type: 'error',
        message: error instanceof ApiClientError ? error.message : es.admin.questionnaire.actionError,
      });
    },
  });

  const saveBehaviorMutation = useMutation({
    mutationFn: async (form: BehaviorFormState) => {
      if (!effectiveProjectId) throw new Error('Proyecto no seleccionado');
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
      };
      if (form.mode === 'create') {
        return apiClient.createBehavior(effectiveProjectId, form.competencyId, payload);
      }
      if (!form.behaviorId) throw new Error('Comportamiento no seleccionado');
      return apiClient.updateBehavior(effectiveProjectId, form.behaviorId, payload);
    },
    onSuccess: (_data, form) => {
      setBehaviorForm(null);
      setFeedback({
        type: 'success',
        message:
          form.mode === 'create'
            ? es.admin.questionnaire.feedbackCreatedBehavior
            : es.admin.questionnaire.feedbackUpdatedBehavior,
      });
      invalidateAll();
    },
    onError: (error) => {
      setFeedback({
        type: 'error',
        message: error instanceof ApiClientError ? error.message : es.admin.questionnaire.actionError,
      });
    },
  });

  const deleteBehaviorMutation = useMutation({
    mutationFn: async (behaviorId: string) => {
      if (!effectiveProjectId) throw new Error('Proyecto no seleccionado');
      return apiClient.deleteBehavior(effectiveProjectId, behaviorId);
    },
    onSuccess: () => {
      setFeedback({ type: 'success', message: es.admin.questionnaire.feedbackDeletedBehavior });
      invalidateAll();
    },
    onError: (error) => {
      setFeedback({
        type: 'error',
        message: error instanceof ApiClientError ? error.message : es.admin.questionnaire.actionError,
      });
    },
  });

  const saveQuestionMutation = useMutation({
    mutationFn: async (form: QuestionFormState) => {
      if (!effectiveProjectId) throw new Error('Proyecto no seleccionado');
      const resolvedBehaviorId = form.behaviorId.trim() || null;
      const resolvedTargetScore = form.type === 'SCALE' ? parseOptionalTargetScore(form.targetScore) : null;

      if (form.mode === 'create') {
        return apiClient.createQuestion(effectiveProjectId, form.competencyId, {
          prompt: form.prompt.trim(),
          type: form.type,
          ...(form.type === 'SCALE'
            ? { scaleMin: 1, scaleMax: form.scaleMax, targetScore: resolvedTargetScore }
            : {}),
          behaviorId: resolvedBehaviorId,
          required: form.required,
        });
      }
      if (!form.questionId) throw new Error('Pregunta no seleccionada');
      return apiClient.updateQuestion(effectiveProjectId, form.questionId, {
        prompt: form.prompt.trim(),
        behaviorId: resolvedBehaviorId,
        required: form.required,
        ...(form.type === 'SCALE' ? { targetScore: resolvedTargetScore } : { targetScore: null }),
        ...(!form.hasAnswers
          ? {
              type: form.type,
              ...(form.type === 'SCALE' ? { scaleMin: 1, scaleMax: form.scaleMax } : {}),
            }
          : {}),
      });
    },
    onSuccess: (_data, form) => {
      setQuestionForm(null);
      setFeedback({
        type: 'success',
        message:
          form.mode === 'create'
            ? es.admin.questionnaire.feedbackCreatedQuestion
            : es.admin.questionnaire.feedbackUpdatedQuestion,
      });
      invalidateAll();
    },
    onError: (error) => {
      setFeedback({
        type: 'error',
        message: error instanceof ApiClientError ? error.message : es.admin.questionnaire.actionError,
      });
    },
  });

  const deleteQuestionMutation = useMutation({
    mutationFn: async (questionId: string) => {
      if (!effectiveProjectId) throw new Error('Proyecto no seleccionado');
      return apiClient.deleteQuestion(effectiveProjectId, questionId);
    },
    onSuccess: () => {
      setFeedback({ type: 'success', message: es.admin.questionnaire.feedbackDeletedQuestion });
      invalidateAll();
    },
    onError: (error) => {
      setFeedback({
        type: 'error',
        message: error instanceof ApiClientError ? error.message : es.admin.questionnaire.actionError,
      });
    },
  });

  const toggleCollapsed = (competencyId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(competencyId)) next.delete(competencyId);
      else next.add(competencyId);
      return next;
    });
  };

  const expandCompetency = (competencyId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      next.delete(competencyId);
      return next;
    });
  };

  const openEditCompetency = (comp: QuestionnaireCompetencyDto) => {
    setFeedback(null);
    setBehaviorForm(null);
    setQuestionForm(null);
    setCompetencyForm({
      mode: 'edit',
      competencyId: comp.id,
      name: comp.name,
      description: comp.description ?? '',
    });
  };

  const openCreateBehavior = (competencyId: string) => {
    setFeedback(null);
    setCompetencyForm(null);
    setQuestionForm(null);
    expandCompetency(competencyId);
    setBehaviorForm({
      mode: 'create',
      competencyId,
      name: '',
      description: '',
    });
  };

  const openEditBehavior = (behavior: QuestionnaireBehaviorDto) => {
    setFeedback(null);
    setCompetencyForm(null);
    setQuestionForm(null);
    expandCompetency(behavior.competencyId);
    setBehaviorForm({
      mode: 'edit',
      competencyId: behavior.competencyId,
      behaviorId: behavior.id,
      name: behavior.name,
      description: behavior.description ?? '',
    });
  };

  const openCreateQuestion = (competencyId: string, presetBehaviorId = '') => {
    setFeedback(null);
    setCompetencyForm(null);
    setBehaviorForm(null);
    expandCompetency(competencyId);
    setQuestionForm({
      mode: 'create',
      competencyId,
      hasAnswers: false,
      prompt: '',
      type: 'SCALE',
      scaleMax: 7,
      behaviorId: presetBehaviorId,
      targetScore: '',
      required: true,
    });
  };

  const openEditQuestion = (question: QuestionnaireQuestionDto) => {
    setFeedback(null);
    setCompetencyForm(null);
    setBehaviorForm(null);
    expandCompetency(question.competencyId);
    setQuestionForm({
      mode: 'edit',
      competencyId: question.competencyId,
      questionId: question.id,
      hasAnswers: question.hasAnswers,
      prompt: question.prompt,
      type: question.type,
      scaleMax: question.scaleMax === 5 ? 5 : 7,
      behaviorId: question.behaviorId ?? '',
      targetScore: question.targetScore !== null ? String(question.targetScore) : '',
      required: question.required,
    });
  };

  const isMutating =
    saveCompetencyMutation.isPending ||
    deleteCompetencyMutation.isPending ||
    saveBehaviorMutation.isPending ||
    deleteBehaviorMutation.isPending ||
    saveQuestionMutation.isPending ||
    deleteQuestionMutation.isPending;

  if (projectsQuery.isPending) {
    return (
      <div className="border-brand-border bg-brand-surface flex flex-col items-center justify-center rounded-2xl border px-6 py-16 text-center shadow-sm">
        <Loader2 className="text-brand-primary size-7 animate-spin" />
        <p className="text-brand-muted mt-3 text-sm">{es.admin.questionnaire.loading}</p>
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <div className="border-brand-border bg-brand-surface rounded-2xl border px-6 py-12 text-center shadow-sm">
        <Layers className="text-brand-primary mx-auto size-8" />
        <p className="text-brand-muted mx-auto mt-3 max-w-md text-sm">{es.admin.questionnaire.noProjects}</p>
      </div>
    );
  }

  const questionnaire = questionnaireQuery.data;

  return (
    <div className="space-y-5">
      {/* Header + Project Selector + Add Competency */}
      <section className="border-brand-border bg-brand-surface rounded-2xl border p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-brand-ink flex items-center gap-2 text-lg font-semibold">
              <Layers className="text-brand-primary size-5" />
              {es.admin.questionnaire.title}
            </h2>
            <p className="text-brand-muted mt-1 text-sm">{es.admin.questionnaire.subtitle}</p>
          </div>

          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setBehaviorForm(null);
              setQuestionForm(null);
              setCompetencyForm({ mode: 'create', name: '', description: '' });
            }}
            disabled={isMutating}
            className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition-colors disabled:opacity-60"
          >
            <Plus className="size-4" />
            {es.admin.questionnaire.addCompetencyButton}
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full sm:max-w-sm">
            <label
              htmlFor="questionnaire-project-select"
              className="text-brand-muted mb-1 block text-xs font-medium"
            >
              {es.admin.questionnaire.projectSelectorLabel}
            </label>
            <select
              id="questionnaire-project-select"
              value={effectiveProjectId ?? ''}
              onChange={(e) => {
                setSelectedProjectId(e.target.value);
                setCompetencyForm(null);
                setBehaviorForm(null);
                setQuestionForm(null);
                setFeedback(null);
              }}
              className="border-brand-border bg-brand-background text-brand-ink focus:border-brand-primary min-h-11 w-full rounded-xl border px-3 text-sm outline-none"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {questionnaire && (
            <span className="border-brand-border bg-brand-background text-brand-muted inline-flex items-center self-start rounded-full border px-3 py-1 text-xs font-medium sm:self-auto">
              {es.admin.questionnaire.summaryBadge(
                questionnaire.totalCompetencies,
                questionnaire.totalBehaviors,
                questionnaire.totalQuestions,
              )}
            </span>
          )}
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-brand-success/30 bg-brand-success-bg text-brand-success'
              : 'border-brand-danger/30 bg-brand-danger-bg text-brand-danger'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="size-4 shrink-0" />
          ) : (
            <AlertCircle className="size-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Create / Edit Competency Form */}
      {competencyForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveCompetencyMutation.mutate(competencyForm);
          }}
          className="border-brand-primary/40 bg-brand-surface space-y-4 rounded-2xl border p-4 shadow-sm sm:p-5"
        >
          <h3 className="text-brand-ink text-sm font-semibold">
            {competencyForm.mode === 'create'
              ? es.admin.questionnaire.newCompetencyTitle
              : es.admin.questionnaire.editCompetencyTitle}
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="competency-name-input"
                className="text-brand-muted mb-1 block text-xs font-medium"
              >
                {es.admin.questionnaire.competencyNameLabel}
              </label>
              <input
                id="competency-name-input"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={competencyForm.name}
                onChange={(e) => {
                  setCompetencyForm({ ...competencyForm, name: e.target.value });
                }}
                placeholder={es.admin.questionnaire.competencyNamePlaceholder}
                className="border-brand-border bg-brand-background text-brand-ink focus:border-brand-primary min-h-11 w-full rounded-xl border px-3 text-sm outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="competency-desc-input"
                className="text-brand-muted mb-1 block text-xs font-medium"
              >
                {es.admin.questionnaire.competencyDescriptionLabel}
              </label>
              <input
                id="competency-desc-input"
                type="text"
                maxLength={500}
                value={competencyForm.description}
                onChange={(e) => {
                  setCompetencyForm({ ...competencyForm, description: e.target.value });
                }}
                placeholder={es.admin.questionnaire.competencyDescriptionPlaceholder}
                className="border-brand-border bg-brand-background text-brand-ink focus:border-brand-primary min-h-11 w-full rounded-xl border px-3 text-sm outline-none"
              />
            </div>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => {
                setCompetencyForm(null);
              }}
              className="border-brand-border bg-brand-surface text-brand-ink hover:bg-brand-background inline-flex min-h-11 items-center justify-center rounded-xl border px-4 text-sm font-medium"
            >
              {es.admin.questionnaire.cancel}
            </button>
            <button
              type="submit"
              disabled={saveCompetencyMutation.isPending || competencyForm.name.trim().length < 2}
              className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
            >
              {saveCompetencyMutation.isPending && <Loader2 className="size-4 animate-spin" />}
              {saveCompetencyMutation.isPending
                ? es.admin.questionnaire.saving
                : es.admin.questionnaire.saveCompetency}
            </button>
          </div>
        </form>
      )}

      {/* Questionnaire Body */}
      {questionnaireQuery.isPending ? (
        <div className="border-brand-border bg-brand-surface flex items-center justify-center gap-2 rounded-2xl border py-12 text-sm">
          <Loader2 className="text-brand-primary size-5 animate-spin" />
          <span className="text-brand-muted">{es.admin.questionnaire.loading}</span>
        </div>
      ) : questionnaireQuery.isError || !questionnaire ? (
        <div className="border-brand-danger/30 bg-brand-danger-bg rounded-2xl border p-6 text-center">
          <p className="text-brand-danger text-sm font-medium">
            {questionnaireQuery.error instanceof ApiClientError
              ? questionnaireQuery.error.message
              : es.admin.questionnaire.loadError}
          </p>
          <button
            type="button"
            onClick={() => {
              void questionnaireQuery.refetch();
            }}
            className="border-brand-border bg-brand-surface text-brand-ink mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-medium"
          >
            <RefreshCw className="size-4" />
            {es.admin.projects.retry}
          </button>
        </div>
      ) : questionnaire.competencies.length === 0 ? (
        <div className="border-brand-border bg-brand-surface rounded-2xl border px-6 py-12 text-center shadow-sm">
          <h3 className="text-brand-ink text-base font-semibold">
            {es.admin.questionnaire.emptyCompetenciesTitle}
          </h3>
          <p className="text-brand-muted mx-auto mt-1.5 max-w-md text-sm">
            {es.admin.questionnaire.emptyCompetenciesBody}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {questionnaire.competencies.map((comp) => {
            const isCollapsed = collapsedIds.has(comp.id);
            const behaviorNameById = new Map(comp.behaviors.map((b) => [b.id, b.name]));

            return (
              <article
                key={comp.id}
                className="border-brand-border bg-brand-surface overflow-hidden rounded-2xl border shadow-sm"
              >
                <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                  <button
                    type="button"
                    onClick={() => {
                      toggleCollapsed(comp.id);
                    }}
                    className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                  >
                    <span className="bg-brand-accent-soft text-brand-accent-text mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold">
                      {comp.sortOrder}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-brand-ink text-base font-semibold">{comp.name}</h3>
                        {comp.behaviors.length > 0 && (
                          <span className="border-brand-primary/30 bg-brand-accent-soft/60 text-brand-accent-text rounded-full border px-2 py-0.5 text-[11px] font-medium">
                            {comp.behaviors.length} comportamientos
                          </span>
                        )}
                        <span className="border-brand-border bg-brand-background text-brand-muted rounded-full border px-2 py-0.5 text-[11px] font-medium">
                          {comp.questions.length} preguntas
                        </span>
                        {comp.hasAnswers && (
                          <span className="border-brand-warning/30 bg-brand-warning-bg text-brand-warning inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium">
                            <Lock className="size-3" />
                            {es.admin.questionnaire.protectedBadge(comp.answerCount)}
                          </span>
                        )}
                      </div>
                      {comp.description && (
                        <p className="text-brand-muted mt-1 text-xs">{comp.description}</p>
                      )}
                    </div>
                    <span className="text-brand-muted mt-1 shrink-0">
                      {isCollapsed ? <ChevronDown className="size-4" /> : <ChevronUp className="size-4" />}
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        openCreateBehavior(comp.id);
                      }}
                      disabled={isMutating}
                      className="border-brand-border bg-brand-background text-brand-ink hover:border-brand-primary hover:text-brand-primary inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors disabled:opacity-60"
                    >
                      <GitBranch className="size-3.5" />
                      {es.admin.questionnaire.addBehaviorButton}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        openCreateQuestion(comp.id);
                      }}
                      disabled={isMutating}
                      className="border-brand-primary/30 bg-brand-accent-soft text-brand-accent-text hover:opacity-90 inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-opacity disabled:opacity-60"
                    >
                      <Plus className="size-3.5" />
                      {es.admin.questionnaire.addQuestionButton}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        openEditCompetency(comp);
                      }}
                      disabled={isMutating}
                      aria-label={`${es.admin.questionnaire.edit} ${comp.name}`}
                      className="border-brand-border bg-brand-surface text-brand-ink hover:border-brand-primary inline-flex min-h-11 items-center gap-1 rounded-xl border px-3 text-xs font-medium disabled:opacity-60"
                    >
                      <Edit3 className="size-3.5" />
                      <span className="hidden sm:inline">{es.admin.questionnaire.edit}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(es.admin.questionnaire.confirmDeleteCompetency(comp.name))) {
                          setFeedback(null);
                          deleteCompetencyMutation.mutate(comp.id);
                        }
                      }}
                      disabled={isMutating || comp.hasAnswers}
                      title={comp.hasAnswers ? es.admin.questionnaire.protectedDeleteHint : undefined}
                      aria-label={`${es.admin.questionnaire.delete} ${comp.name}`}
                      className="border-brand-danger/30 bg-brand-surface text-brand-danger hover:bg-brand-danger-bg inline-flex min-h-11 items-center gap-1 rounded-xl border px-3 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Trash2 className="size-3.5" />
                      <span className="hidden sm:inline">{es.admin.questionnaire.delete}</span>
                    </button>
                  </div>
                </div>

                {!isCollapsed && (
                  <div className="border-brand-border bg-brand-background/50 space-y-4 border-t p-4 sm:p-5">
                    {/* Level 2: Behaviors List & Form */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-brand-muted flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase">
                          <GitBranch className="text-brand-primary size-3.5" />
                          {es.admin.questionnaire.behaviorsSectionTitle}
                        </h4>
                      </div>

                      {behaviorForm?.competencyId === comp.id && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            saveBehaviorMutation.mutate(behaviorForm);
                          }}
                          className="border-brand-primary/40 bg-brand-surface space-y-3 rounded-xl border p-4 shadow-xs"
                        >
                          <h5 className="text-brand-ink text-xs font-semibold">
                            {behaviorForm.mode === 'create'
                              ? es.admin.questionnaire.newBehaviorTitle
                              : es.admin.questionnaire.editBehaviorTitle}
                          </h5>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label
                                htmlFor="behavior-name-input"
                                className="text-brand-muted mb-1 block text-xs font-medium"
                              >
                                {es.admin.questionnaire.behaviorNameLabel}
                              </label>
                              <input
                                id="behavior-name-input"
                                type="text"
                                required
                                minLength={2}
                                maxLength={160}
                                value={behaviorForm.name}
                                onChange={(e) => {
                                  setBehaviorForm({ ...behaviorForm, name: e.target.value });
                                }}
                                placeholder={es.admin.questionnaire.behaviorNamePlaceholder}
                                className="border-brand-border bg-brand-background text-brand-ink focus:border-brand-primary min-h-11 w-full rounded-xl border px-3 text-sm outline-none"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor="behavior-desc-input"
                                className="text-brand-muted mb-1 block text-xs font-medium"
                              >
                                {es.admin.questionnaire.behaviorDescriptionLabel}
                              </label>
                              <input
                                id="behavior-desc-input"
                                type="text"
                                maxLength={500}
                                value={behaviorForm.description}
                                onChange={(e) => {
                                  setBehaviorForm({ ...behaviorForm, description: e.target.value });
                                }}
                                placeholder={es.admin.questionnaire.behaviorDescriptionPlaceholder}
                                className="border-brand-border bg-brand-background text-brand-ink focus:border-brand-primary min-h-11 w-full rounded-xl border px-3 text-sm outline-none"
                              />
                            </div>
                          </div>
                          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                setBehaviorForm(null);
                              }}
                              className="border-brand-border bg-brand-surface text-brand-ink hover:bg-brand-background inline-flex min-h-10 items-center justify-center rounded-xl border px-4 text-xs font-medium"
                            >
                              {es.admin.questionnaire.cancel}
                            </button>
                            <button
                              type="submit"
                              disabled={saveBehaviorMutation.isPending || behaviorForm.name.trim().length < 2}
                              className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-60"
                            >
                              {saveBehaviorMutation.isPending && (
                                <Loader2 className="size-3.5 animate-spin" />
                              )}
                              {saveBehaviorMutation.isPending
                                ? es.admin.questionnaire.saving
                                : es.admin.questionnaire.saveBehavior}
                            </button>
                          </div>
                        </form>
                      )}

                      {comp.behaviors.length === 0 ? (
                        <p className="border-brand-border bg-brand-surface/60 text-brand-muted rounded-xl border border-dashed px-3.5 py-2.5 text-xs">
                          {es.admin.questionnaire.emptyBehaviors}
                        </p>
                      ) : (
                        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {comp.behaviors.map((beh) => (
                            <li
                              key={beh.id}
                              className="border-brand-border bg-brand-surface flex items-start justify-between gap-2 rounded-xl border px-3.5 py-2.5"
                            >
                              <div className="min-w-0 flex-1 space-y-1">
                                <p className="text-brand-ink text-xs font-semibold sm:text-sm">
                                  {`${String(beh.sortOrder)}. ${beh.name}`}
                                </p>
                                {beh.description && (
                                  <p className="text-brand-muted text-[11px]">{beh.description}</p>
                                )}
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="border-brand-border bg-brand-background text-brand-muted rounded-full border px-2 py-0.5 text-[10px] font-medium">
                                    {es.admin.questionnaire.behaviorQuestionsCount(beh.questionCount)}
                                  </span>
                                  {beh.hasAnswers && (
                                    <span className="border-brand-warning/30 bg-brand-warning-bg text-brand-warning inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium">
                                      <Lock className="size-2.5" />
                                      {es.admin.questionnaire.protectedBadge(beh.answerCount)}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    openEditBehavior(beh);
                                  }}
                                  disabled={isMutating}
                                  aria-label={`${es.admin.questionnaire.edit} ${beh.name}`}
                                  className="border-brand-border bg-brand-background text-brand-ink hover:border-brand-primary inline-flex size-9 items-center justify-center rounded-lg border disabled:opacity-50"
                                >
                                  <Edit3 className="size-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (
                                      window.confirm(es.admin.questionnaire.confirmDeleteBehavior(beh.name))
                                    ) {
                                      setFeedback(null);
                                      deleteBehaviorMutation.mutate(beh.id);
                                    }
                                  }}
                                  disabled={isMutating || beh.hasAnswers}
                                  title={
                                    beh.hasAnswers ? es.admin.questionnaire.behaviorProtectedHint : undefined
                                  }
                                  aria-label={`${es.admin.questionnaire.delete} ${beh.name}`}
                                  className="border-brand-danger/30 bg-brand-background text-brand-danger hover:bg-brand-danger-bg inline-flex size-9 items-center justify-center rounded-lg border disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                  <Trash2 className="size-3.5" />
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Level 3: Create / Edit Question Form */}
                    {questionForm?.competencyId === comp.id && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          saveQuestionMutation.mutate(questionForm);
                        }}
                        className="border-brand-primary/40 bg-brand-surface space-y-3 rounded-xl border p-4 shadow-xs"
                      >
                        <h4 className="text-brand-ink text-xs font-semibold">
                          {questionForm.mode === 'create'
                            ? es.admin.questionnaire.newQuestionTitle
                            : es.admin.questionnaire.editQuestionTitle}
                        </h4>

                        {questionForm.hasAnswers && (
                          <p className="border-brand-warning/30 bg-brand-warning-bg text-brand-warning flex items-start gap-2 rounded-lg border px-3 py-2 text-xs">
                            <Lock className="mt-0.5 size-3.5 shrink-0" />
                            <span>{es.admin.questionnaire.protectedScaleHint}</span>
                          </p>
                        )}

                        <div>
                          <label
                            htmlFor="question-prompt-input"
                            className="text-brand-muted mb-1 block text-xs font-medium"
                          >
                            {es.admin.questionnaire.questionPromptLabel}
                          </label>
                          <textarea
                            id="question-prompt-input"
                            rows={2}
                            required
                            minLength={5}
                            maxLength={500}
                            value={questionForm.prompt}
                            onChange={(e) => {
                              setQuestionForm({ ...questionForm, prompt: e.target.value });
                            }}
                            placeholder={es.admin.questionnaire.questionPromptPlaceholder}
                            className="border-brand-border bg-brand-background text-brand-ink focus:border-brand-primary w-full rounded-xl border p-3 text-sm outline-none"
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          <div>
                            <label
                              htmlFor="question-behavior-select"
                              className="text-brand-muted mb-1 block text-xs font-medium"
                            >
                              {es.admin.questionnaire.questionBehaviorLabel}
                            </label>
                            <select
                              id="question-behavior-select"
                              value={questionForm.behaviorId}
                              onChange={(e) => {
                                setQuestionForm({ ...questionForm, behaviorId: e.target.value });
                              }}
                              className="border-brand-border bg-brand-background text-brand-ink min-h-11 w-full rounded-xl border px-3 text-sm outline-none"
                            >
                              <option value="">{es.admin.questionnaire.questionBehaviorNone}</option>
                              {comp.behaviors.map((beh) => (
                                <option key={beh.id} value={beh.id}>
                                  {`${String(beh.sortOrder)}. ${beh.name}`}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor="question-type-select"
                              className="text-brand-muted mb-1 block text-xs font-medium"
                            >
                              {es.admin.questionnaire.questionTypeLabel}
                            </label>
                            <select
                              id="question-type-select"
                              value={questionForm.type}
                              disabled={questionForm.hasAnswers}
                              onChange={(e) => {
                                setQuestionForm({
                                  ...questionForm,
                                  type: e.target.value === 'TEXT' ? 'TEXT' : 'SCALE',
                                });
                              }}
                              className="border-brand-border bg-brand-background text-brand-ink min-h-11 w-full rounded-xl border px-3 text-sm outline-none disabled:opacity-55"
                            >
                              <option value="SCALE">{es.admin.questionnaire.typeScale}</option>
                              <option value="TEXT">{es.admin.questionnaire.typeText}</option>
                            </select>
                          </div>

                          {questionForm.type === 'SCALE' && (
                            <div>
                              <label
                                htmlFor="question-scale-select"
                                className="text-brand-muted mb-1 block text-xs font-medium"
                              >
                                {es.admin.questionnaire.scaleRangeLabel}
                              </label>
                              <select
                                id="question-scale-select"
                                value={String(questionForm.scaleMax)}
                                disabled={questionForm.hasAnswers}
                                onChange={(e) => {
                                  setQuestionForm({
                                    ...questionForm,
                                    scaleMax: e.target.value === '5' ? 5 : 7,
                                  });
                                }}
                                className="border-brand-border bg-brand-background text-brand-ink min-h-11 w-full rounded-xl border px-3 text-sm outline-none disabled:opacity-55"
                              >
                                <option value="7">{es.admin.questionnaire.scale1to7}</option>
                                <option value="5">{es.admin.questionnaire.scale1to5}</option>
                              </select>
                            </div>
                          )}

                          {questionForm.type === 'SCALE' && (
                            <div>
                              <label
                                htmlFor="question-target-input"
                                className="text-brand-muted mb-1 block text-xs font-medium"
                              >
                                {es.admin.questionnaire.questionTargetScoreLabel}
                              </label>
                              <input
                                id="question-target-input"
                                type="number"
                                min={1}
                                max={questionForm.scaleMax}
                                step={0.5}
                                value={questionForm.targetScore}
                                onChange={(e) => {
                                  setQuestionForm({ ...questionForm, targetScore: e.target.value });
                                }}
                                placeholder={es.admin.questionnaire.questionTargetScorePlaceholder}
                                className="border-brand-border bg-brand-background text-brand-ink focus:border-brand-primary min-h-11 w-full rounded-xl border px-3 text-sm tabular-nums outline-none"
                              />
                              <p className="text-brand-muted mt-1 text-[11px]">
                                {es.admin.questionnaire.questionTargetScoreHint(1, questionForm.scaleMax)}
                              </p>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <label className="border-brand-border bg-brand-background text-brand-ink flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs font-medium">
                            <input
                              type="checkbox"
                              checked={questionForm.required}
                              onChange={(e) => {
                                setQuestionForm({ ...questionForm, required: e.target.checked });
                              }}
                              className="size-4 accent-blue-600"
                            />
                            <span>{es.admin.questionnaire.requiredLabel}</span>
                          </label>

                          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                setQuestionForm(null);
                              }}
                              className="border-brand-border bg-brand-surface text-brand-ink hover:bg-brand-background inline-flex min-h-11 items-center justify-center rounded-xl border px-4 text-xs font-medium"
                            >
                              {es.admin.questionnaire.cancel}
                            </button>
                            <button
                              type="submit"
                              disabled={
                                saveQuestionMutation.isPending || questionForm.prompt.trim().length < 5
                              }
                              className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold disabled:opacity-60"
                            >
                              {saveQuestionMutation.isPending && (
                                <Loader2 className="size-3.5 animate-spin" />
                              )}
                              {saveQuestionMutation.isPending
                                ? es.admin.questionnaire.saving
                                : es.admin.questionnaire.saveCompetency.replace('competencia', 'pregunta')}
                            </button>
                          </div>
                        </div>
                      </form>
                    )}

                    {/* Level 3: Questions List */}
                    {comp.questions.length === 0 ? (
                      <p className="text-brand-muted py-3 text-center text-xs">
                        {es.admin.questionnaire.emptyQuestions}
                      </p>
                    ) : (
                      <ul className="space-y-2.5">
                        {comp.questions.map((q) => {
                          const linkedBehaviorName = q.behaviorId ? behaviorNameById.get(q.behaviorId) : null;
                          return (
                            <li
                              key={q.id}
                              className="border-brand-border bg-brand-surface flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0 flex-1 space-y-1.5">
                                {linkedBehaviorName && (
                                  <p className="text-brand-primary flex items-center gap-1 text-[11px] font-semibold">
                                    <GitBranch className="size-3 shrink-0" />
                                    <span>{linkedBehaviorName}</span>
                                  </p>
                                )}
                                <p className="text-brand-ink text-sm leading-snug">{q.prompt}</p>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="border-brand-primary/30 bg-brand-accent-soft text-brand-accent-text rounded-full border px-2 py-0.5 text-[11px] font-medium">
                                    {q.type === 'SCALE'
                                      ? es.admin.questionnaire.scaleBadge(q.scaleMin, q.scaleMax)
                                      : es.admin.questionnaire.textBadge}
                                  </span>
                                  {q.targetScore !== null && (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-900 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-100">
                                      <Target className="size-3" />
                                      {es.admin.questionnaire.targetBadge(q.targetScore)}
                                    </span>
                                  )}
                                  <span
                                    className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                                      q.required
                                        ? 'border-brand-border bg-brand-background text-brand-ink'
                                        : 'border-brand-border bg-brand-surface text-brand-muted'
                                    }`}
                                  >
                                    {q.required
                                      ? es.admin.questionnaire.requiredBadge
                                      : es.admin.questionnaire.optionalBadge}
                                  </span>
                                  {q.hasAnswers && (
                                    <span className="border-brand-warning/30 bg-brand-warning-bg text-brand-warning inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium">
                                      <Lock className="size-3" />
                                      {es.admin.questionnaire.protectedBadge(q.answerCount)}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-2 self-end sm:self-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    openEditQuestion(q);
                                  }}
                                  disabled={isMutating}
                                  aria-label={`${es.admin.questionnaire.edit} pregunta`}
                                  className="border-brand-border bg-brand-surface text-brand-ink hover:border-brand-primary inline-flex min-h-11 items-center gap-1 rounded-xl border px-3 text-xs font-medium disabled:opacity-60"
                                >
                                  <Edit3 className="size-3.5" />
                                  <span>{es.admin.questionnaire.edit}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (window.confirm(es.admin.questionnaire.confirmDeleteQuestion)) {
                                      setFeedback(null);
                                      deleteQuestionMutation.mutate(q.id);
                                    }
                                  }}
                                  disabled={isMutating || q.hasAnswers}
                                  title={
                                    q.hasAnswers ? es.admin.questionnaire.protectedDeleteHint : undefined
                                  }
                                  aria-label={`${es.admin.questionnaire.delete} pregunta`}
                                  className="border-brand-danger/30 bg-brand-surface text-brand-danger hover:bg-brand-danger-bg inline-flex min-h-11 items-center gap-1 rounded-xl border px-3 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                  <Trash2 className="size-3.5" />
                                  <span>{es.admin.questionnaire.delete}</span>
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
