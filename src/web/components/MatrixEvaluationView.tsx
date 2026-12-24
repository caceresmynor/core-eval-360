import { CheckCircle2, Lock, Send } from 'lucide-react';
import { Fragment } from 'react';

import type { AssignmentRelationship } from '../../shared/types';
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

interface MatrixEvaluationViewProps {
  readonly competencies: readonly EvaluationCompetencyDto[];
  readonly questions: readonly EvaluationQuestionDto[];
  readonly assignments: readonly EvaluatorAssignmentDto[];
  readonly onRequestSubmit: (assignment: EvaluatorAssignmentDto) => void;
  readonly submittingId: string | null;
}

export function MatrixEvaluationView({
  competencies,
  questions,
  assignments,
  onRequestSubmit,
  submittingId,
}: MatrixEvaluationViewProps) {
  const answers = useEvaluationStore((s) => s.answers);
  const missingByAssignment = useEvaluationStore((s) => s.missingByAssignment);
  const setRating = useEvaluationStore((s) => s.setRating);
  const setText = useEvaluationStore((s) => s.setText);

  return (
    <div className="border-brand-border bg-brand-surface rounded-brand overflow-hidden border shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left">
          <thead>
            <tr className="border-brand-border bg-brand-background/70 border-b">
              <th
                scope="col"
                className="border-brand-border bg-brand-surface sticky left-0 z-20 min-w-[220px] max-w-[280px] border-r px-4 py-3.5 align-bottom text-xs font-semibold tracking-wide uppercase"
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
                    className={`border-brand-border min-w-[230px] border-r px-3.5 py-3 align-top last:border-r-0 ${
                      isCompleted ? 'bg-brand-success/5' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{asgn.evaluatee.name}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="bg-brand-background text-brand-muted rounded-full px-2 py-0.5 text-[11px] font-medium">
                            {relationshipLabel(asgn.relationship)}
                          </span>
                          <span className="text-brand-muted text-[11px] font-medium">
                            {progress.answeredCount}/{progress.totalQuestions}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          isCompleted
                            ? 'bg-brand-success/15 text-brand-success'
                            : 'bg-brand-warning/15 text-brand-warning'
                        }`}
                      >
                        {isCompleted && <CheckCircle2 className="size-3" />}
                        {isCompleted ? t.evaluations.statusCompleted : t.evaluations.statusPending}
                      </span>
                    </div>

                    {!isCompleted && (
                      <button
                        type="button"
                        onClick={() => {
                          onRequestSubmit(asgn);
                        }}
                        disabled={submittingId === asgn.id}
                        className={`rounded-brand mt-2.5 inline-flex min-h-11 w-full items-center justify-center gap-1.5 px-3 text-xs font-semibold transition-opacity ${
                          missingCount === 0
                            ? 'bg-brand-primary text-brand-primary-contrast hover:opacity-90'
                            : 'border-brand-border bg-brand-surface text-brand-muted border hover:opacity-90'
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
                <tr className="bg-brand-background/60">
                  <th
                    scope="colgroup"
                    colSpan={assignments.length + 1}
                    className="px-4 py-2.5 text-left text-xs font-bold tracking-wide uppercase"
                  >
                    <span>{comp.name}</span>
                    {comp.description && (
                      <span className="text-brand-muted ml-2 font-normal normal-case">
                        — {comp.description}
                      </span>
                    )}
                  </th>
                </tr>

                {comp.questions.map((q) => {
                  const scale = q.type === 'RATING' ? ratingRange(q) : [];

                  return (
                    <tr key={q.id} className="align-top">
                      <th
                        scope="row"
                        className="border-brand-border bg-brand-surface sticky left-0 z-10 border-r px-4 py-3.5 text-sm font-normal"
                      >
                        <p className="leading-snug font-medium">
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
                        const highlightedMissing = missingByAssignment.get(asgn.id)?.includes(q.id) ?? false;

                        return (
                          <td
                            key={asgn.id}
                            className={`border-brand-border border-r px-3 py-3 last:border-r-0 ${
                              isCompleted
                                ? 'bg-brand-success/5'
                                : highlightedMissing
                                  ? 'bg-brand-danger/10 ring-brand-danger/50 ring-1 ring-inset'
                                  : ''
                            }`}
                          >
                            {q.type === 'RATING' ? (
                              <div
                                role="radiogroup"
                                aria-label={`${q.prompt} — ${asgn.evaluatee.name}`}
                                className="flex flex-wrap gap-1.5"
                              >
                                {scale.map((num) => {
                                  const selected = entry?.ratingValue === num;
                                  return (
                                    <button
                                      key={num}
                                      type="button"
                                      role="radio"
                                      aria-checked={selected}
                                      disabled={isCompleted}
                                      onClick={() => {
                                        setRating(asgn.id, q.id, num);
                                      }}
                                      className={`rounded-brand grid min-h-11 min-w-11 place-items-center border text-sm font-semibold transition-colors ${
                                        selected
                                          ? 'border-brand-primary bg-brand-primary text-brand-primary-contrast'
                                          : 'border-brand-border bg-brand-background text-brand-text hover:border-brand-primary/60'
                                      } disabled:cursor-not-allowed disabled:opacity-75`}
                                    >
                                      {num}
                                    </button>
                                  );
                                })}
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
                                className="border-brand-border bg-brand-background rounded-brand focus:border-brand-primary w-full resize-y border p-2.5 text-sm outline-none disabled:cursor-not-allowed disabled:opacity-75"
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
            <tr className="border-brand-border bg-brand-background/50 border-t">
              <td className="border-brand-border bg-brand-surface sticky left-0 z-10 border-r px-4 py-3 text-xs font-medium">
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
                        className="bg-brand-primary text-brand-primary-contrast rounded-brand inline-flex min-h-11 w-full items-center justify-center gap-1.5 px-3 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-60"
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
  );
}
