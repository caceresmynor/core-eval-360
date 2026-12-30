import { Play, Sparkles } from 'lucide-react';

import { es } from '../../i18n/es';
import type { TourId } from './walkthrough-steps';

interface WelcomeTourBannerProps {
  readonly tourId: TourId;
  readonly onStart: () => void;
  readonly onDismiss: () => void;
}

export function WelcomeTourBanner({ tourId, onStart, onDismiss }: WelcomeTourBannerProps) {
  const body = tourId === 'admin' ? es.help.welcomeAdminBody : es.help.welcomeEvaluatorBody;

  return (
    <section
      aria-label={es.help.welcomeTitle}
      className="no-print border-brand-primary/30 bg-brand-accent-soft/70 text-brand-text flex flex-col gap-3 rounded-2xl border px-4 py-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between print:hidden"
    >
      <div className="flex min-w-0 items-start gap-3">
        <div className="bg-brand-primary text-brand-primary-contrast grid size-9 shrink-0 place-items-center rounded-xl">
          <Sparkles className="size-4" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold">{es.help.welcomeTitle}</p>
          <p className="text-brand-muted mt-0.5 text-xs leading-relaxed">{body}</p>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onStart}
          className="bg-brand-primary text-brand-primary-contrast hover:bg-brand-primary-hover inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap transition-colors"
        >
          <Play className="size-3.5" />
          <span>{es.help.welcomeStart}</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="border-brand-border bg-brand-surface text-brand-muted hover:text-brand-text inline-flex min-h-10 items-center justify-center rounded-xl border px-3 text-xs font-medium whitespace-nowrap transition-colors"
        >
          {es.help.welcomeDismiss}
        </button>
      </div>
    </section>
  );
}
