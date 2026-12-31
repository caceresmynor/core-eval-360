import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  LayoutGrid,
  Loader2,
  Save,
  UserCheck,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { IndividualEvaluationView } from '../components/IndividualEvaluationView';
import { TOUR_HIGHLIGHT_CLASS, TOUR_TARGET_IDS } from '../components/help/walkthrough-steps';
import { WelcomeTourBanner } from '../components/help/WelcomeTourBanner';
import { MatrixEvaluationView } from '../components/MatrixEvaluationView';
import { useWalkthrough } from '../hooks/useWalkthrough';
import { es } from '../i18n/es';
import { ApiClientError, apiClient, type EvaluatorAssignmentDto } from '../lib/api-client';
import { computeMissingRequiredIds, useEvaluationStore } from '../stores/evaluation-store';

const t = es;
const AUTOSAVE_DEBOUNCE_MS = 900;

export function EvaluationsPage({ userId }: { readonly userId: string }) {
  const walkthrough = useWalkthrough();
  const hydrated = useEvaluationStore((s) => s.hydrated);
  const competencies = useEvaluationStore((s) => s.competencies);
  const questions = useEvaluationStore((s) => s.questions);
  const projects = useEvaluationStore((s) => s.projects);
  const answers = useEvaluationStore((s) => s.answers);
  const viewMode = useEvaluationStore((s) => s.viewMode);
  const selectedProjectId = useEvaluationStore((s) => s.selectedProjectId);
  const selectedAssignmentId = useEvaluationStore((s) => s.selectedAssignmentId);
  const dirtyAssignments = useEvaluationStore((s) => s.dirtyAssignments);
  const saveStatus = useEvaluationStore((s) => s.saveStatus);
  const saveError = useEvaluationStore((s) => s.saveError);

  const hydrate = useEvaluationStore((s) => s.hydrate);
  const setViewMode = useEvaluationStore((s) => s.setViewMode);
  const selectProject = useEvaluationStore((s) => s.selectProject);
  const selectAssignment = useEvaluationStore((s) => s.selectAssignment);
  const setSaveStatus = useEvaluationStore((s) => s.setSaveStatus);
  const markSaved = useEvaluationStore((s) => s.markSaved);
  const setMissingHighlight = useEvaluationStore((s) => s.setMissingHighlight);
  const markCompleted = useEvaluationStore((s) => s.markCompleted);
  const getDirtyPayload = useEvaluationStore((s) => s.getDirtyPayload);

  const [confirmTarget, setConfirmTarget] = useState<EvaluatorAssignmentDto | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    readonly kind: 'success' | 'error';
    readonly message: string;
    readonly nextPendingId?: string;
  } | null>(null);

  const hydratedUserRef = useRef<string | null>(null);

  const query = useQuery({
    queryKey: ['my-evaluations', userId],
    queryFn: () => apiClient.fetchMyEvaluations(),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (query.data && hydratedUserRef.current !== userId) {
      hydratedUserRef.current = userId;
      hydrate(query.data);
    }
  }, [hydrate, query.data, userId]);

  const flushDirtyAssignments = useCallback(
    async (specificAssignmentId?: string): Promise<boolean> => {
      const store = useEvaluationStore.getState();
      const targetIds = specificAssignmentId
        ? store.dirtyAssignments.has(specificAssignmentId)
          ? [specificAssignmentId]
          : []
        : [...store.dirtyAssignments];

      if (targetIds.length === 0) return true;

      setSaveStatus('saving', null);
      try {
        for (const id of targetIds) {
          const payload = getDirtyPayload(id);
          if (payload.length === 0) {
            markSaved(id);
            continue;
          }
          await apiClient.saveDraftAnswers(id, payload);
          markSaved(id);
        }
        return true;
      } catch (err) {
        const message = err instanceof ApiClientError ? err.message : t.evaluations.saveError;
        setSaveStatus('error', message);
        return false;
      }
    },
    [getDirtyPayload, markSaved, setSaveStatus],
  );

  // Debounced autosave (~900 ms) whenever dirtyAssignments or answers change
  useEffect(() => {
    if (dirtyAssignments.size === 0) return;
    const timer = window.setTimeout(() => {
      void flushDirtyAssignments();
    }, AUTOSAVE_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [answers, dirtyAssignments, flushDirtyAssignments]);

  const activeProject = projects.find((p) => p.id === selectedProjectId) ?? projects[0] ?? null;
  const activeCompetencies = activeProject?.competencies ?? competencies;
  const activeQuestions =
    activeProject?.competencies !== undefined
      ? activeProject.competencies.flatMap((c) => c.questions)
      : questions;
  const activeScaleLabels = activeProject?.scaleLabels ?? null;
  const assignments = activeProject?.assignments ?? [];

  const totalAssignments = assignments.length;
  const completedAssignments = assignments.filter((a) => a.status === 'COMPLETED').length;
  const allCompleted = totalAssignments > 0 && completedAssignments === totalAssignments;
  const globalPercent =
    totalAssignments === 0 ? 0 : Math.round((completedAssignments / totalAssignments) * 100);

  const handleRequestSubmit = (assignment: EvaluatorAssignmentDto) => {
    setBanner(null);
    const missing = computeMissingRequiredIds(activeQuestions, answers, assignment.id);
    if (missing.length > 0) {
      setMissingHighlight(assignment.id, missing);
      setBanner({ kind: 'error', message: t.evaluations.missingRequiredAlert(missing.length) });
      return;
    }
    setConfirmTarget(assignment);
  };

  const handleConfirmSubmit = async () => {
    if (!confirmTarget) return;
    const target = confirmTarget;
    setConfirmTarget(null);
    setSubmittingId(target.id);
    setBanner(null);

    try {
      const savedOk = await flushDirtyAssignments(target.id);
      if (!savedOk) {
        setBanner({ kind: 'error', message: t.evaluations.saveError });
        return;
      }

      const result = await apiClient.submitAssignment(target.id);
      markCompleted(target.id, result.completedAt);

      const updatedProject = useEvaluationStore.getState().projects.find((p) => p.id === target.projectId);
      const nextPending = updatedProject?.assignments.find((a) => a.status === 'PENDING');

      setBanner({
        kind: 'success',
        message: t.evaluations.submittedToast(target.evaluatee.name),
        ...(nextPending ? { nextPendingId: nextPending.id } : {}),
      });
    } catch (err) {
      const message = err instanceof ApiClientError ? err.message : 'No fue posible enviar la evaluación.';
      setBanner({ kind: 'error', message });
    } finally {
      setSubmittingId(null);
    }
  };

  if (query.isPending && !hydrated) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <Loader2 className="text-brand-primary size-8 animate-spin" />
        <p className="text-brand-muted mt-3 text-sm">{t.evaluations.loading}</p>
      </div>
    );
  }

  if (query.isError && !hydrated) {
    return (
      <section className="border-brand-border bg-brand-surface rounded-brand mx-auto max-w-lg border p-6 text-center shadow-sm">
        <AlertCircle className="text-brand-danger mx-auto size-8" />
        <p className="mt-3 font-semibold">{t.evaluations.loadError}</p>
        <button
          type="button"
          onClick={() => {
            void query.refetch();
          }}
          className="bg-brand-primary text-brand-primary-contrast rounded-brand mt-4 min-h-11 px-4 text-sm font-medium"
        >
          {t.evaluations.retry}
        </button>
      </section>
    );
  }

  if (!activeProject || assignments.length === 0) {
    return (
      <section className="border-brand-border bg-brand-surface rounded-brand mx-auto max-w-lg border p-8 text-center shadow-sm">
        <ClipboardCheck className="text-brand-muted mx-auto size-10" />
        <h1 className="mt-4 text-lg font-semibold">{t.evaluations.emptyTitle}</h1>
        <p className="text-brand-muted mt-2 text-sm">{t.evaluations.emptyDescription}</p>
      </section>
    );
  }

  const activeTourStep = walkthrough.activeTour === 'evaluator' ? walkthrough.currentStep : null;
  const showWelcomeBanner = !walkthrough.activeTour && walkthrough.evaluatorStatus === 'pending';

  return (
    <div className={`space-y-4 ${walkthrough.activeTour === 'evaluator' ? 'pb-52 sm:pb-24 print:pb-0' : ''}`}>
      {showWelcomeBanner && (
        <WelcomeTourBanner
          tourId="evaluator"
          onStart={() => {
            walkthrough.start('evaluator');
          }}
          onDismiss={() => {
            walkthrough.dismissWelcome('evaluator');
          }}
        />
      )}

      {/* Compact Header & Controls */}
      <section
        data-tour-id={TOUR_TARGET_IDS.evaluatorAssignments}
        className={`border-brand-border bg-brand-surface rounded-brand scroll-mt-36 border p-3.5 shadow-sm sm:scroll-mt-28 sm:p-5 ${
          activeTourStep?.targetId === TOUR_TARGET_IDS.evaluatorAssignments ? TOUR_HIGHLIGHT_CLASS : ''
        }`}
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h1 className="text-lg font-semibold tracking-tight sm:text-xl">{t.evaluations.title}</h1>
              {projects.length === 1 && (
                <span className="text-brand-muted truncate text-xs font-medium sm:text-sm">
                  · {activeProject.name}
                </span>
              )}
            </div>
            <p className="text-brand-muted mt-0.5 hidden text-xs sm:block sm:text-sm">
              {t.evaluations.subtitle}
            </p>
          </div>

          {/* Dual view toggle */}
          <div
            role="group"
            aria-label="Modo de visualización"
            data-tour-id={TOUR_TARGET_IDS.evaluatorDualView}
            className={`border-brand-border bg-brand-background rounded-brand grid scroll-mt-36 grid-cols-2 gap-1 border p-1 sm:inline-grid sm:scroll-mt-28 ${
              activeTourStep?.targetId === TOUR_TARGET_IDS.evaluatorDualView ? TOUR_HIGHLIGHT_CLASS : ''
            }`}
          >
            <button
              type="button"
              aria-pressed={viewMode === 'matrix'}
              onClick={() => {
                setViewMode('matrix');
              }}
              className={`rounded-brand inline-flex min-h-11 items-center justify-center gap-2 px-3 text-xs font-semibold transition-colors sm:px-3.5 sm:text-sm ${
                viewMode === 'matrix'
                  ? 'bg-brand-primary text-brand-primary-contrast shadow-xs'
                  : 'text-brand-muted hover:text-brand-text'
              }`}
            >
              <LayoutGrid className="size-4" />
              <span>{t.evaluations.viewMatrix}</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'individual'}
              onClick={() => {
                setViewMode('individual');
              }}
              className={`rounded-brand inline-flex min-h-11 items-center justify-center gap-2 px-3 text-xs font-semibold transition-colors sm:px-3.5 sm:text-sm ${
                viewMode === 'individual'
                  ? 'bg-brand-primary text-brand-primary-contrast shadow-xs'
                  : 'text-brand-muted hover:text-brand-text'
              }`}
            >
              <UserCheck className="size-4" />
              <span>{t.evaluations.viewIndividual}</span>
            </button>
          </div>
        </div>

        {/* Project selector (when multiple), compact progress bar and draft save status */}
        <div className="border-brand-border mt-3 flex flex-col gap-2.5 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1 space-y-2">
            {projects.length > 1 && (
              <label className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                <span className="text-brand-muted font-medium">{t.evaluations.projectLabel}:</span>
                <select
                  value={activeProject.id}
                  onChange={(e) => {
                    selectProject(e.target.value);
                  }}
                  className="border-brand-border bg-brand-background rounded-brand min-h-11 border px-3 text-sm font-medium"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="flex items-center gap-2.5">
              <progress
                aria-label="Progreso global"
                value={completedAssignments}
                max={totalAssignments}
                className="brand-progress h-2.5 flex-1"
              />
              <span className="text-brand-muted shrink-0 text-xs font-semibold">
                {t.evaluations.globalProgress(completedAssignments, totalAssignments)} (
                {String(globalPercent)}%)
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2.5 sm:justify-end">
            <span aria-live="polite" className="text-brand-muted text-xs font-medium">
              {saveStatus === 'saving'
                ? t.evaluations.saving
                : saveStatus === 'error'
                  ? (saveError ?? t.evaluations.saveError)
                  : dirtyAssignments.size > 0
                    ? t.evaluations.unsavedChanges
                    : saveStatus === 'saved'
                      ? t.evaluations.saved
                      : ''}
            </span>
            <button
              type="button"
              onClick={() => {
                void flushDirtyAssignments();
              }}
              disabled={dirtyAssignments.size === 0 || saveStatus === 'saving'}
              className="border-brand-border bg-brand-background text-brand-text hover:border-brand-primary rounded-brand inline-flex min-h-11 items-center gap-1.5 border px-3 text-xs font-semibold transition-colors disabled:opacity-50"
            >
              <Save className="size-3.5" />
              <span>{t.evaluations.saveDraft}</span>
            </button>
          </div>
        </div>
      </section>

      {allCompleted && (
        <div className="border-brand-success/30 bg-brand-success/10 text-brand-success rounded-brand flex items-start gap-3 border p-4">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="text-sm font-semibold">{t.evaluations.allDoneTitle}</p>
            <p className="mt-0.5 text-xs opacity-90">{t.evaluations.allDoneDescription}</p>
          </div>
        </div>
      )}

      {banner && (
        <div
          role={banner.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-brand flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm font-medium ${
            banner.kind === 'success'
              ? 'border-brand-success/30 bg-brand-success/10 text-brand-success'
              : 'border-brand-danger/30 bg-brand-danger/10 text-brand-danger'
          }`}
        >
          <span>{banner.message}</span>
          {banner.nextPendingId && (
            <button
              type="button"
              onClick={() => {
                const nextId = banner.nextPendingId;
                if (nextId) {
                  selectAssignment(nextId);
                  setViewMode('individual');
                }
                setBanner(null);
              }}
              className="bg-brand-primary text-brand-primary-contrast rounded-brand min-h-11 px-3.5 text-xs font-semibold"
            >
              {t.evaluations.advanceToNext}
            </button>
          )}
        </div>
      )}

      {activeScaleLabels && Object.keys(activeScaleLabels).length > 0 && (
        <section
          aria-label={t.evaluations.scaleLegendTitle}
          className="border-brand-border bg-brand-surface rounded-brand border px-4 py-3 shadow-xs"
        >
          <p className="text-brand-muted mb-2 text-[11px] font-semibold tracking-wide uppercase">
            {t.evaluations.scaleLegendTitle}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {Object.entries(activeScaleLabels)
              .sort((a, b) => Number(a[0]) - Number(b[0]))
              .map(([level, label]) => (
                <span
                  key={level}
                  className="border-brand-border bg-brand-background text-brand-text inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs"
                >
                  <span className="text-brand-primary font-bold tabular-nums">{level}</span>
                  <span className="text-brand-muted">{label}</span>
                </span>
              ))}
          </div>
        </section>
      )}

      <div
        data-tour-id={TOUR_TARGET_IDS.evaluatorContent}
        className={`scroll-mt-36 sm:scroll-mt-28 ${
          activeTourStep?.targetId === TOUR_TARGET_IDS.evaluatorContent ? TOUR_HIGHLIGHT_CLASS : ''
        }`}
      >
        {viewMode === 'matrix' ? (
          <MatrixEvaluationView
            competencies={activeCompetencies}
            questions={activeQuestions}
            assignments={assignments}
            scaleLabels={activeScaleLabels}
            onRequestSubmit={handleRequestSubmit}
            submittingId={submittingId}
          />
        ) : (
          <IndividualEvaluationView
            competencies={activeCompetencies}
            questions={activeQuestions}
            assignments={assignments}
            scaleLabels={activeScaleLabels}
            selectedAssignmentId={selectedAssignmentId}
            onSelectAssignment={selectAssignment}
            onRequestSubmit={handleRequestSubmit}
            submittingId={submittingId}
          />
        )}
      </div>

      {/* Confirmation dialog */}
      {confirmTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-submit-title"
          className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"
        >
          <div className="border-brand-border bg-brand-surface rounded-brand w-full max-w-md border p-6 shadow-xl">
            <h2 id="confirm-submit-title" className="text-lg font-semibold">
              {t.evaluations.confirmSubmitTitle}
            </h2>
            <p className="text-brand-muted mt-2 text-sm leading-relaxed">
              {t.evaluations.confirmSubmitBody(confirmTarget.evaluatee.name)}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmTarget(null);
                }}
                className="border-brand-border rounded-brand min-h-11 border px-4 text-sm font-medium"
              >
                {t.evaluations.confirmCancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleConfirmSubmit();
                }}
                className="bg-brand-primary text-brand-primary-contrast rounded-brand min-h-11 px-4 text-sm font-semibold"
              >
                {t.evaluations.confirmProceed}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
