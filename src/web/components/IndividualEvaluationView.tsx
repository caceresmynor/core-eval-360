import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Lock, Send } from 'lucide-react';

import { getScaleLabel } from '../../shared/scale-labels';
import type { AssignmentRelationship, ScaleLabels } from '../../shared/types';
import { es } from '../i18n/es';
import type {
  EvaluationCompetencyDto,
  EvaluationQuestionDto,
  EvaluatorAssignmentDto,
} from '../lib/api-client';
import { answerKey, computeAssignmentProgress, useEvaluationStore } from '../stores/evaluation-store';

const t = es;

function relationshipLabel(rel: AssignmentRelationship): string {
  switch (rel) {
    case 'SELF':
      return t.relationships.SELF;
    case 'MANAGER':
      return t.relationships.MANAGER;
    case 'PEER':
      return t.relationships.PEER;
    case 'DIRECT_REPORT':
      return t.relationships.DIRECT_REPORT;
    case 'OTHER':
      return t.relationships.OTHER;
  }
}

function ratingRange(q: EvaluationQuestionDto): number[] {
  const nums: number[] = [];
  for (let n = q.scaleMin; n <= q.scaleMax; n += 1) {
    nums.push(n);
  }
  return nums;
}

interface IndividualEvaluationViewProps {
  readonly competencies: readonly EvaluationCompetencyDto[];
  readonly questions: readonly EvaluationQuestionDto[];
  readonly assignments: readonly EvaluatorAssignmentDto[];
  readonly scaleLabels?: ScaleLabels | null;
  readonly selectedAssignmentId: string | null;
  readonly onSelectAssignment: (assignmentId: string) => void;
  readonly onRequestSubmit: (assignment: EvaluatorAssignmentDto) => void;
  readonly submittingId: string | null;
}

export function IndividualEvaluationView({
  competencies,
  questions,
  assignments,
  scaleLabels = null,
  selectedAssignmentId,
  onSelectAssignment,
  onRequestSubmit,
  submittingId,
}: IndividualEvaluationViewProps) {
  const answers = useEvaluationStore((s) => s.answers);
  const missingByAssignment = useEvaluationStore((s) => s.missingByAssignment);
  const setRating = useEvaluationStore((s) => s.setRating);
  const setText = useEvaluationStore((s) => s.setText);

  const currentIndex = Math.max(
    0,
    assignments.findIndex((a) => a.id === selectedAssignmentId),
  );
  const current = assignments.at(currentIndex) ?? assignments[0];
  if (!current) return null;

  const isCompleted = current.status === 'COMPLETED';
  const currentProgress = computeAssignmentProgress(questions, answers, current.id);
  const highlightedMissing = missingByAssignment.get(current.id) ?? [];

  const prevAssignment = currentIndex > 0 ? assignments.at(currentIndex - 1) : undefined;
  const nextAssignment = currentIndex < assignments.length - 1 ? assignments.at(currentIndex + 1) : undefined;

  return (
    <div className="space-y-5">
      {/* Horizontal evaluatee selector pills */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={!prevAssignment}
          onClick={() => {
            if (prevAssignment) onSelectAssignment(prevAssignment.id);
          }}
          aria-label={t.evaluations.prevEvaluatee}
          className="border-brand-border bg-brand-surface rounded-brand inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center border disabled:opacity-40"
        >
          <ChevronLeft className="size-5" />
        </button>

        <div
          role="tablist"
          aria-label="Personas a evaluar"
          className="flex flex-1 gap-2 overflow-x-auto py-0.5"
        >
          {assignments.map((asgn) => {
            const active = asgn.id === current.id;
            const prog = computeAssignmentProgress(questions, answers, asgn.id);
            const done = asgn.status === 'COMPLETED';
            const isSelf = asgn.relationship === 'SELF';
            return (
              <button
                key={asgn.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  onSelectAssignment(asgn.id);
                }}
                className={`rounded-brand inline-flex min-h-11 shrink-0 items-center gap-2 border px-3.5 text-sm font-medium transition-colors ${
                  active
                    ? 'border-brand-primary bg-brand-primary text-brand-primary-contrast'
                    : done
                      ? 'border-brand-success/40 bg-brand-success/10 text-brand-success'
                      : 'border-brand-border bg-brand-surface text-brand-text hover:border-brand-primary/60'
                }`}
              >
                {done && <CheckCircle2 className="size-4 shrink-0" />}
                <span className="max-w-36 truncate">{asgn.evaluatee.name}</span>
                {isSelf && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      active
                        ? 'bg-white/25 text-current'
                        : 'border border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                    }`}
                  >
                    {t.relationships.SELF}
                  </span>
                )}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                    active ? 'bg-white/20 text-current' : 'bg-brand-background text-brand-muted'
                  }`}
                >
                  {prog.answeredCount}/{prog.totalQuestions}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={!nextAssignment}
          onClick={() => {
            if (nextAssignment) onSelectAssignment(nextAssignment.id);
          }}
          aria-label={t.evaluations.nextEvaluatee}
          className="border-brand-border bg-brand-surface rounded-brand inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center border disabled:opacity-40"
        >
          <ChevronRight className="size-5" />
        </button>
      </div>

      {/* Selected evaluatee summary card */}
      <div
        className={`border-brand-border rounded-brand flex flex-wrap items-center justify-between gap-3 border p-4 sm:p-5 ${
          isCompleted ? 'bg-brand-success/5 border-brand-success/30' : 'bg-brand-surface'
        }`}
      >
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">{current.evaluatee.name}</h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                current.relationship === 'SELF'
                  ? 'border border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                  : 'bg-brand-background text-brand-muted font-medium'
              }`}
            >
              {relationshipLabel(current.relationship)}
            </span>
          </div>
          <p className="text-brand-muted mt-0.5 text-xs">{current.evaluatee.email}</p>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-brand-muted text-sm font-medium">
            {currentProgress.answeredCount} / {currentProgress.totalQuestions}
          </span>
          {isCompleted ? (
            <span className="bg-brand-success/15 text-brand-success inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
              <Lock className="size-3.5" />
              <span>{t.evaluations.readOnlyBadge}</span>
            </span>
          ) : (
            <span className="bg-brand-warning/15 text-brand-warning rounded-full px-3 py-1 text-xs font-semibold">
              {t.evaluations.statusPending}
            </span>
          )}
        </div>
      </div>

      {highlightedMissing.length > 0 && !isCompleted && (
        <div
          role="alert"
          className="border-brand-danger/30 bg-brand-danger/10 text-brand-danger rounded-brand flex items-center gap-2.5 border px-4 py-3 text-sm font-medium"
        >
          <AlertTriangle className="size-4 shrink-0" />
          <span>{t.evaluations.missingRequiredAlert(highlightedMissing.length)}</span>
        </div>
      )}

      {/* Competency cards */}
      {competencies.map((comp) => (
        <section
          key={comp.id}
          className="border-brand-border bg-brand-surface rounded-brand border p-4 shadow-sm sm:p-6"
        >
          <div className="border-brand-border border-b pb-3">
            <h3 className="text-base font-semibold">{comp.name}</h3>
            {comp.description && <p className="text-brand-muted mt-1 text-sm">{comp.description}</p>}
          </div>

          <div className="divide-brand-border mt-2 divide-y">
            {comp.questions.map((q) => {
              const entry = answers.get(answerKey(current.id, q.id));
              const isMissing = highlightedMissing.includes(q.id);
              const scale = q.type === 'RATING' ? ratingRange(q) : [];

              return (
                <div
                  key={q.id}
                  className={`py-4 first:pt-3 last:pb-1 ${
                    isMissing ? 'bg-brand-danger/5 rounded-brand -mx-2 px-2' : ''
                  }`}
                >
                  {q.behaviorName && (
                    <p className="text-brand-primary mb-1 text-[11px] font-semibold tracking-wide uppercase">
                      {q.behaviorName}
                    </p>
                  )}
                  <p className="text-sm leading-snug font-medium">
                    {q.prompt}
                    {q.isRequired && (
                      <span
                        aria-label={t.evaluations.requiredLabel}
                        className="text-brand-danger ml-1 font-bold"
                      >
                        {t.evaluations.requiredMark}
                      </span>
                    )}
                  </p>

                  {q.type === 'RATING' ? (
                    <div className="mt-3">
                      <div
                        role="radiogroup"
                        aria-label={q.prompt}
                        className={`grid gap-1.5 sm:gap-2 ${
                          scale.length <= 5
                            ? 'grid-cols-5'
                            : scale.length === 6
                              ? 'grid-cols-6'
                              : 'grid-cols-7'
                        }`}
                      >
                        {scale.map((num) => {
                          const selected = entry?.ratingValue === num;
                          const levelLabel = getScaleLabel(scaleLabels, num);
                          return (
                            <button
                              key={num}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              aria-label={levelLabel ? `${String(num)} — ${levelLabel}` : String(num)}
                              title={levelLabel}
                              disabled={isCompleted}
                              onClick={() => {
                                setRating(current.id, q.id, num);
                              }}
                              className={`rounded-brand flex min-h-11 w-full flex-col items-center justify-center border px-1 py-1.5 text-center transition-colors ${
                                selected
                                  ? 'border-brand-primary bg-brand-primary text-brand-primary-contrast shadow-xs'
                                  : 'border-brand-border bg-brand-background text-brand-text hover:border-brand-primary hover:bg-brand-accent-soft hover:text-brand-accent-text'
                              } disabled:cursor-not-allowed disabled:opacity-70`}
                            >
                              <span className="text-sm font-semibold tabular-nums">{num}</span>
                              {levelLabel && (
                                <span
                                  className={`mt-0.5 hidden text-[10px] leading-tight sm:block ${
                                    selected ? 'opacity-95' : 'text-brand-muted'
                                  }`}
                                >
                                  {levelLabel}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      <div className="text-brand-muted mt-1.5 flex items-center justify-between text-[11px] font-medium">
                        <span>
                          {(() => {
                            const low = getScaleLabel(scaleLabels, q.scaleMin);
                            return low
                              ? `${String(q.scaleMin)} · ${low}`
                              : t.evaluations.scaleLowLabel(q.scaleMin);
                          })()}
                        </span>
                        <span>
                          {(() => {
                            const high = getScaleLabel(scaleLabels, q.scaleMax);
                            return high
                              ? `${String(q.scaleMax)} · ${high}`
                              : t.evaluations.scaleHighLabel(q.scaleMax);
                          })()}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <textarea
                      rows={4}
                      disabled={isCompleted}
                      value={entry?.textValue ?? ''}
                      onChange={(e) => {
                        setText(current.id, q.id, e.target.value);
                      }}
                      placeholder={t.evaluations.openPlaceholder}
                      aria-label={q.prompt}
                      className="border-brand-border bg-brand-background rounded-brand focus:border-brand-primary mt-3 w-full resize-y border p-3 text-sm outline-none disabled:cursor-not-allowed disabled:opacity-75"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {/* Footer actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex gap-2">
          <button
            type="button"
            disabled={!prevAssignment}
            onClick={() => {
              if (prevAssignment) onSelectAssignment(prevAssignment.id);
            }}
            className="border-brand-border bg-brand-surface rounded-brand inline-flex min-h-11 items-center gap-1.5 border px-4 text-sm font-medium disabled:opacity-40"
          >
            <ChevronLeft className="size-4" />
            <span>{t.evaluations.prevEvaluatee}</span>
          </button>
          <button
            type="button"
            disabled={!nextAssignment}
            onClick={() => {
              if (nextAssignment) onSelectAssignment(nextAssignment.id);
            }}
            className="border-brand-border bg-brand-surface rounded-brand inline-flex min-h-11 items-center gap-1.5 border px-4 text-sm font-medium disabled:opacity-40"
          >
            <span>{t.evaluations.nextEvaluatee}</span>
            <ChevronRight className="size-4" />
          </button>
        </div>

        {!isCompleted && (
          <button
            type="button"
            onClick={() => {
              onRequestSubmit(current);
            }}
            disabled={submittingId === current.id}
            className="bg-brand-primary text-brand-primary-contrast rounded-brand inline-flex min-h-11 items-center gap-2 px-5 text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            <Send className="size-4" />
            <span>
              {submittingId === current.id ? t.evaluations.submitting : t.evaluations.submitEvaluation}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
