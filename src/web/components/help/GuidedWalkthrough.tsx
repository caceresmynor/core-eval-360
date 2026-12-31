import { ChevronLeft, ChevronRight, X } from 'lucide-react';

import { es } from '../../i18n/es';
import type { WalkthroughStep } from './walkthrough-steps';

interface GuidedWalkthroughProps {
  readonly steps: readonly WalkthroughStep[];
  readonly stepIndex: number;
  readonly onPrev: () => void;
  readonly onNext: () => void;
  readonly onClose: () => void;
}

export function GuidedWalkthrough({ steps, stepIndex, onPrev, onNext, onClose }: GuidedWalkthroughProps) {
  const step = stepIndex >= 0 && stepIndex < steps.length ? steps.at(stepIndex) : undefined;
  if (!step) return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex >= steps.length - 1;

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-label={step.title}
      aria-live="polite"
      className="no-print border-brand-primary/40 bg-brand-surface text-brand-text fixed inset-x-3 bottom-3 z-50 rounded-2xl border p-4 shadow-2xl sm:right-5 sm:bottom-5 sm:left-auto sm:w-[420px] print:hidden"
    >
      {/* Header row */}
      <div className="flex items-center justify-between gap-2">
        <span className="bg-brand-accent-soft text-brand-accent-text inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums">
          {es.help.stepCounter(stepIndex + 1, steps.length)}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label={es.help.closeTour}
          className="text-brand-muted hover:bg-brand-background hover:text-brand-text inline-flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Discrete CSP-safe step progress segments (zero inline styles) */}
      <div aria-hidden="true" className="mt-3 flex gap-1">
        {steps.map((item, idx) => (
          <div
            key={item.id}
            className={`h-1.5 flex-1 rounded-full transition-colors ${
              idx <= stepIndex ? 'bg-brand-primary' : 'bg-brand-border'
            }`}
          />
        ))}
      </div>

      {/* Step copy */}
      <div className="mt-3">
        <h3 className="text-sm leading-snug font-bold">{step.title}</h3>
        <p className="text-brand-muted mt-1 text-xs leading-relaxed">{step.description}</p>
      </div>

      {/* Controls */}
      <div className="mt-4 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onPrev}
          disabled={isFirst}
          className="border-brand-border bg-brand-background text-brand-text hover:border-brand-primary inline-flex min-h-10 items-center gap-1 rounded-xl border px-3 text-xs font-semibold transition-colors disabled:opacity-40"
        >
          <ChevronLeft className="size-4" />
          <span>{es.help.prev}</span>
        </button>

        <span className="text-brand-muted hidden text-[10px] sm:inline">← → · Esc</span>

        <button
          type="button"
          onClick={onNext}
          className="bg-brand-primary text-brand-primary-contrast hover:bg-brand-primary-hover inline-flex min-h-10 items-center gap-1 rounded-xl px-4 text-xs font-semibold transition-colors"
        >
          <span>{isLast ? es.help.finish : es.help.next}</span>
          {!isLast && <ChevronRight className="size-4" />}
        </button>
      </div>
    </aside>
  );
}
