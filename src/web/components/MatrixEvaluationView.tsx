import { CheckCircle2, Lock, Send } from 'lucide-react';
import { Fragment } from 'react';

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

function relationshipBadgeClass(rel: AssignmentRelationship): string {
  return rel === 'SELF'
    ? 'border border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold'
    : 'bg-brand-surface border-brand-border text-brand-muted border font-medium';
}

function ratingRange(q: EvaluationQuestionDto): number[] {
  const nums: number[] = [];
  for (let n = q.scaleMin; n <= q.scaleMax; n += 1) {
    nums.push(n);
  }
  return nums;
}

function scaleGridColsClass(count: number): string {
  if (count <= 5) return 'grid-cols-5';
  if (count === 6) return 'grid-cols-6';
  return 'grid-cols-7';
}

interface MatrixEvaluationViewProps {
  readonly competencies: readonly EvaluationCompetencyDto[];
  readonly questions: readonly EvaluationQuestionDto[];
  readonly assignments: readonly EvaluatorAssignmentDto[];
  readonly scaleLabels?: ScaleLabels | null;
  readonly onRequestSubmit: (assignment: EvaluatorAssignmentDto) => void;
  readonly submittingId: string | null;
}

export function MatrixEvaluationView({
  competencies,
  questions,
  assignments,
  scaleLabels = null,
  onRequestSubmit,
  submittingId,
}: MatrixEvaluationViewProps) {
  const answers = useEvaluationStore((s) => s.answers);
  const missingByAssignment = useEvaluationStore((s) => s.missingByAssignment);
  const setRating = useEvaluationStore((s) => s.setRating);
  const setText = useEvaluationStore((s) => s.setText);

  return (
    <div className="space-y-4">
      {/* MOBILE (< md): Question-Grouped Matrix — zero clipped columns, 100% width cards */}
      <div className="space-y-4 md:hidden">
        {/* Compact horizontal strip of evaluatees with progress & Submit */}
        <section aria-label={t.evaluations.matrixEvaluateesStrip} className="space-y-2">
          <p className="text-brand-muted text-xs font-semibold tracking-wide uppercase">
            {t.evaluations.matrixEvaluateesStrip}
          </p>
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {assignments.map((asgn) => {
              const progress = computeAssignmentProgress(questions, answers, asgn.id);
              const isCompleted = asgn.status === 'COMPLETED';
              const missingCount = progress.requiredQuestions - progress.requiredAnsweredCount;

              return (
                <div
                  key={asgn.id}
                  className={`rounded-brand flex w-56 shrink-0 flex-col justify-between gap-2.5 border p-3 shadow-xs ${
                    isCompleted
                      ? 'border-brand-success/30 bg-brand-success-bg'
                      : 'border-brand-border bg-brand-surface'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-brand-text truncate text-sm font-semibold">{asgn.evaluatee.name}</p>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          isCompleted
                            ? 'bg-brand-surface text-brand-success'
                            : 'bg-brand-warning-bg text-brand-warning'
                        }`}
                      >
                        {isCompleted && <CheckCircle2 className="size-3" />}
                        {isCompleted ? t.evaluations.statusCompleted : t.evaluations.statusPending}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] ${relationshipBadgeClass(asgn.relationship)}`}
                      >
                        {relationshipLabel(asgn.relationship)}
                      </span>
                      <span className="text-brand-text font-semibold">
                        {progress.answeredCount}/{progress.totalQuestions}
                      </span>
                    </div>
                    <progress
                      aria-label={`${asgn.evaluatee.name} progreso`}
                      value={progress.answeredCount}
                      max={Math.max(1, progress.totalQuestions)}
                      className="brand-progress mt-1.5 h-1.5 w-full"
                    />
                  </div>

                  {isCompleted ? (
                    <span className="text-brand-success inline-flex min-h-11 items-center justify-center gap-1.5 text-xs font-semibold">
                      <Lock className="size-3.5" />
                      <span>{t.evaluations.readOnlyBadge}</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onRequestSubmit(asgn);
                      }}
                      disabled={submittingId === asgn.id}
                      className={`rounded-brand inline-flex min-h-11 w-full items-center justify-center gap-1.5 px-3 text-xs font-semibold transition-colors disabled:opacity-60 ${
                        missingCount === 0
                          ? 'bg-brand-primary text-brand-primary-contrast hover:bg-brand-primary-hover'
                          : 'border-brand-border bg-brand-background text-brand-text hover:border-brand-primary border'
                      }`}
                    >
                      <Send className="size-3.5" />
                      <span>
                        {submittingId === asgn.id ? t.evaluations.submitting : t.evaluations.submitButton}
                      </span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Competency sections -> Full-width Question cards -> Evaluatee rows */}
        {competencies.map((comp) => (
          <section key={comp.id} className="space-y-3">
            <div className="px-0.5">
              <h2 className="text-brand-text text-sm font-bold tracking-wide uppercase">{comp.name}</h2>
              {comp.description && <p className="text-brand-muted mt-0.5 text-xs">{comp.description}</p>}
            </div>

            {comp.questions.map((q) => {
              const scale = q.type === 'RATING' ? ratingRange(q) : [];
              return (
                <article
                  key={q.id}
                  className="border-brand-border bg-brand-surface rounded-brand border p-4 shadow-xs"
                >
                  <div className="border-brand-border border-b pb-3">
                    {q.behaviorName && (
                      <p className="text-brand-primary mb-0.5 text-[11px] font-semibold tracking-wide uppercase">
                        {q.behaviorName}
                      </p>
                    )}
                    <p className="text-brand-text text-sm leading-snug font-semibold">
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
                    <p className="text-brand-muted mt-1 text-[11px]">
                      {q.type === 'RATING'
                        ? `${t.evaluations.typeRating} ${String(q.scaleMin)}–${String(q.scaleMax)}`
                        : t.evaluations.typeOpen}
                    </p>
                  </div>

                  <div className="divide-brand-border mt-2 divide-y">
                    {assignments.map((asgn) => {
                      const isCompleted = asgn.status === 'COMPLETED';
                      const entry = answers.get(answerKey(asgn.id, q.id));
                      const highlightedMissing = missingByAssignment.get(asgn.id)?.includes(q.id) ?? false;
                      const lowText = getScaleLabel(scaleLabels, q.scaleMin);
                      const highText = getScaleLabel(scaleLabels, q.scaleMax);

                      return (
                        <div
                          key={asgn.id}
                          className={`py-3.5 first:pt-3 last:pb-1 ${
                            highlightedMissing ? 'bg-brand-danger-bg rounded-brand -mx-2 px-2' : ''
                          }`}
                        >
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="text-brand-text truncate text-sm font-medium">
                                {asgn.evaluatee.name}
                              </span>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ${relationshipBadgeClass(asgn.relationship)}`}
                              >
                                {relationshipLabel(asgn.relationship)}
                              </span>
                            </div>
                            {isCompleted && (
                              <Lock
                                aria-label={t.evaluations.readOnlyBadge}
                                className="text-brand-success size-3.5 shrink-0"
                              />
                            )}
                          </div>

                          {q.type === 'RATING' ? (
                            <div>
                              <div
                                role="radiogroup"
                                aria-label={`${q.prompt} — ${asgn.evaluatee.name}`}
                                className={`grid gap-1.5 ${scaleGridColsClass(scale.length)}`}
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
                                      title={levelLabel ?? undefined}
                                      disabled={isCompleted}
                                      onClick={() => {
                                        setRating(asgn.id, q.id, num);
                                      }}
                                      className={`rounded-brand grid min-h-11 w-full place-items-center border text-sm font-semibold transition-colors ${
                                        selected
                                          ? 'border-brand-primary bg-brand-primary text-brand-primary-contrast shadow-xs'
                                          : 'border-brand-border bg-brand-background text-brand-text hover:border-brand-primary hover:bg-brand-accent-soft hover:text-brand-accent-text'
                                      } disabled:cursor-not-allowed disabled:opacity-70`}
                                    >
                                      {num}
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="text-brand-muted mt-1 flex items-center justify-between text-[11px]">
                                <span>
                                  {lowText
                                    ? `${String(q.scaleMin)} · ${lowText}`
                                    : t.evaluations.scaleLowLabel(q.scaleMin)}
                                </span>
                                <span>
                                  {highText
                                    ? `${String(q.scaleMax)} · ${highText}`
                                    : t.evaluations.scaleHighLabel(q.scaleMax)}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <textarea
                              rows={3}
                              disabled={isCompleted}
                              value={entry?.textValue ?? ''}
                              onChange={(e) => {
                                setText(asgn.id, q.id, e.target.value);
                              }}
                              placeholder={t.evaluations.openPlaceholderShort}
                              aria-label={`${q.prompt} — ${asgn.evaluatee.name}`}
                              className="border-brand-border bg-brand-background rounded-brand focus:border-brand-primary w-full resize-y border p-2.5 text-sm outline-none disabled:cursor-not-allowed disabled:opacity-70"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </section>
        ))}
      </div>

      {/* DESKTOP / TABLET (md+): Semantic Matrix Table with sticky question column and single-line 1-7 scale */}
      <div className="border-brand-border bg-brand-surface rounded-brand hidden overflow-hidden border shadow-sm md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left">
            <thead>
              <tr className="border-brand-border bg-brand-background border-b">
                <th
                  scope="col"
                  className="border-brand-border bg-brand-surface sticky left-0 z-20 w-[260px] min-w-[240px] max-w-[300px] border-r px-4 py-3.5 align-bottom text-xs font-semibold tracking-wide uppercase shadow-[2px_0_6px_-2px_rgba(15,23,42,0.08)]"
                >
                  {t.evaluations.questionHeader}
                </th>
                {assignments.map((asgn) => {
                  const progress = computeAssignmentProgress(questions, answers, asgn.id);
                  const isCompleted = asgn.status === 'COMPLETED';
                  const missingCount = progress.requiredQuestions - progress.requiredAnsweredCount;

                  return (
                    <th
                      key={asgn.id}
                      scope="col"
                      className={`border-brand-border min-w-[310px] border-r px-3.5 py-3 align-top last:border-r-0 ${
                        isCompleted ? 'bg-brand-success-bg/70' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-brand-text truncate text-sm font-semibold">
                            {asgn.evaluatee.name}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] ${relationshipBadgeClass(asgn.relationship)}`}
                            >
                              {relationshipLabel(asgn.relationship)}
                            </span>
                            <span className="text-brand-muted text-[11px] font-semibold">
                              {progress.answeredCount}/{progress.totalQuestions}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            isCompleted
                              ? 'bg-brand-success-bg text-brand-success'
                              : 'bg-brand-warning-bg text-brand-warning'
                          }`}
                        >
                          {isCompleted && <CheckCircle2 className="size-3" />}
                          {isCompleted ? t.evaluations.statusCompleted : t.evaluations.statusPending}
                        </span>
                      </div>

                      <progress
                        aria-label={`${asgn.evaluatee.name} progreso`}
                        value={progress.answeredCount}
                        max={Math.max(1, progress.totalQuestions)}
                        className="brand-progress mt-2 h-1.5 w-full"
                      />

                      {!isCompleted && (
                        <button
                          type="button"
                          onClick={() => {
                            onRequestSubmit(asgn);
                          }}
                          disabled={submittingId === asgn.id}
                          className={`rounded-brand mt-2.5 inline-flex min-h-11 w-full items-center justify-center gap-1.5 px-3 text-xs font-semibold transition-colors disabled:opacity-60 ${
                            missingCount === 0
                              ? 'bg-brand-primary text-brand-primary-contrast hover:bg-brand-primary-hover'
                              : 'border-brand-border bg-brand-surface text-brand-text hover:border-brand-primary border'
                          }`}
                        >
                          <Send className="size-3.5" />
                          <span>
                            {submittingId === asgn.id ? t.evaluations.submitting : t.evaluations.submitButton}
                          </span>
                        </button>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-brand-border divide-y">
              {competencies.map((comp) => (
                <Fragment key={comp.id}>
                  <tr className="bg-brand-background/80">
                    <th
                      scope="colgroup"
                      colSpan={assignments.length + 1}
                      className="p-0 text-left text-xs font-bold tracking-wide uppercase"
                    >
                      <div className="sticky left-0 inline-block max-w-[calc(100vw-4rem)] px-4 py-2.5">
                        <span className="text-brand-text">{comp.name}</span>
                        {comp.description && (
                          <span className="text-brand-muted ml-2 font-normal normal-case">
                            — {comp.description}
                          </span>
                        )}
                      </div>
                    </th>
                  </tr>

                  {comp.questions.map((q) => {
                    const scale = q.type === 'RATING' ? ratingRange(q) : [];

                    return (
                      <tr key={q.id} className="align-top">
                        <th
                          scope="row"
                          className="border-brand-border bg-brand-surface sticky left-0 z-10 border-r px-4 py-3.5 text-sm font-normal shadow-[2px_0_6px_-2px_rgba(15,23,42,0.06)]"
                        >
                          {q.behaviorName && (
                            <p className="text-brand-primary mb-0.5 text-[11px] font-semibold tracking-wide uppercase">
                              {q.behaviorName}
                            </p>
                          )}
                          <p className="text-brand-text leading-snug font-medium">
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
                          <p className="text-brand-muted mt-1 text-[11px]">
                            {q.type === 'RATING'
                              ? `${t.evaluations.typeRating} ${String(q.scaleMin)}–${String(q.scaleMax)}`
                              : t.evaluations.typeOpen}
                          </p>
                        </th>

                        {assignments.map((asgn) => {
                          const isCompleted = asgn.status === 'COMPLETED';
                          const entry = answers.get(answerKey(asgn.id, q.id));
                          const highlightedMissing =
                            missingByAssignment.get(asgn.id)?.includes(q.id) ?? false;
                          const lowText = getScaleLabel(scaleLabels, q.scaleMin);
                          const highText = getScaleLabel(scaleLabels, q.scaleMax);

                          return (
                            <td
                              key={asgn.id}
                              className={`border-brand-border border-r px-3 py-3 last:border-r-0 ${
                                isCompleted
                                  ? 'bg-brand-success-bg/40'
                                  : highlightedMissing
                                    ? 'bg-brand-danger-bg ring-brand-danger/50 ring-1 ring-inset'
                                    : ''
                              }`}
                            >
                              {q.type === 'RATING' ? (
                                <div>
                                  <div
                                    role="radiogroup"
                                    aria-label={`${q.prompt} — ${asgn.evaluatee.name}`}
                                    className={`grid gap-1 ${scaleGridColsClass(scale.length)}`}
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
                                          aria-label={
                                            levelLabel ? `${String(num)} — ${levelLabel}` : String(num)
                                          }
                                          title={levelLabel ?? undefined}
                                          disabled={isCompleted}
                                          onClick={() => {
                                            setRating(asgn.id, q.id, num);
                                          }}
                                          className={`rounded-brand grid min-h-11 w-full place-items-center border text-sm font-semibold transition-colors ${
                                            selected
                                              ? 'border-brand-primary bg-brand-primary text-brand-primary-contrast shadow-xs'
                                              : 'border-brand-border bg-brand-background text-brand-text hover:border-brand-primary hover:bg-brand-accent-soft hover:text-brand-accent-text'
                                          } disabled:cursor-not-allowed disabled:opacity-70`}
                                        >
                                          {num}
                                        </button>
                                      );
                                    })}
                                  </div>
                                  <div className="text-brand-muted mt-1 flex items-center justify-between text-[10px]">
                                    <span>
                                      {lowText
                                        ? `${String(q.scaleMin)} · ${lowText}`
                                        : t.evaluations.scaleLowLabel(q.scaleMin)}
                                    </span>
                                    <span>
                                      {highText
                                        ? `${String(q.scaleMax)} · ${highText}`
                                        : t.evaluations.scaleHighLabel(q.scaleMax)}
                                    </span>
                                  </div>
                                </div>
                              ) : (
                                <textarea
                                  rows={3}
                                  disabled={isCompleted}
                                  value={entry?.textValue ?? ''}
                                  onChange={(e) => {
                                    setText(asgn.id, q.id, e.target.value);
                                  }}
                                  placeholder={t.evaluations.openPlaceholderShort}
                                  aria-label={`${q.prompt} — ${asgn.evaluatee.name}`}
                                  className="border-brand-border bg-brand-background rounded-brand focus:border-brand-primary w-full resize-y border p-2.5 text-sm outline-none disabled:cursor-not-allowed disabled:opacity-70"
                                />
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>

            <tfoot>
              <tr className="border-brand-border bg-brand-background/70 border-t">
                <td className="border-brand-border bg-brand-surface text-brand-muted sticky left-0 z-10 border-r px-4 py-3 text-xs font-semibold shadow-[2px_0_6px_-2px_rgba(15,23,42,0.06)]">
                  {t.evaluations.submitEvaluation}
                </td>
                {assignments.map((asgn) => {
                  const isCompleted = asgn.status === 'COMPLETED';
                  return (
                    <td key={asgn.id} className="border-brand-border border-r px-3 py-3 last:border-r-0">
                      {isCompleted ? (
                        <span className="text-brand-success inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold">
                          <Lock className="size-3.5" />
                          <span>{t.evaluations.readOnlyBadge}</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            onRequestSubmit(asgn);
                          }}
                          disabled={submittingId === asgn.id}
                          className="bg-brand-primary text-brand-primary-contrast hover:bg-brand-primary-hover rounded-brand inline-flex min-h-11 w-full items-center justify-center gap-1.5 px-3 text-xs font-semibold transition-colors disabled:opacity-60"
                        >
                          <Send className="size-3.5" />
                          <span>
                            {submittingId === asgn.id
                              ? t.evaluations.submitting
                              : `${t.evaluations.submitButton} (${asgn.evaluatee.name.split(' ')[0] ?? ''})`}
                          </span>
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
