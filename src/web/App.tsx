import type { HealthResponse } from '../shared/types';
import { StatusRow, type Tone } from './components/StatusRow';
import { useHealth, type HealthState } from './hooks/use-health';
import { es } from './i18n/es';

const t = es;

function databaseStatus(data: HealthResponse): { tone: Tone; label: string } {
  if (!data.dbBound) return { tone: 'warning', label: t.status.dbPendingBinding };
  if (!data.dbConnected) return { tone: 'danger', label: t.status.dbDisconnected };
  if (!data.schemaReady) return { tone: 'warning', label: t.status.dbPendingMigration };
  return { tone: 'success', label: t.status.dbReady };
}

function overall(state: HealthState): { tone: Tone; label: string } {
  if (state.kind === 'error') return { tone: 'danger', label: t.status.overallDown };
  if (state.kind === 'ready' && (!state.data.dbConnected || !state.data.schemaReady)) {
    return { tone: 'warning', label: t.status.overallDegraded };
  }
  return { tone: 'success', label: t.status.overallOk };
}

const BANNER_CLASS: Record<Tone, string> = {
  success: 'border-brand-success/30 bg-brand-success/10 text-brand-success',
  warning: 'border-brand-warning/30 bg-brand-warning/10 text-brand-warning',
  danger: 'border-brand-danger/30 bg-brand-danger/10 text-brand-danger',
  neutral: 'border-brand-border bg-brand-surface text-brand-text',
};

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'medium' }).format(date);
}

export function App() {
  const { state, refreshing, refresh } = useHealth();
  const summary = overall(state);
  const dbStatus = state.kind === 'ready' ? databaseStatus(state.data) : null;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4 pt-[max(env(safe-area-inset-top),1.5rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)] sm:px-6">
      <header className="flex items-center gap-3 pb-8">
        <div
          aria-hidden="true"
          className="bg-brand-primary text-brand-primary-contrast rounded-brand grid size-10 place-items-center text-lg font-semibold"
        >
          360
        </div>
        <div className="min-w-0">
          <p className="text-base leading-tight font-semibold">{t.app.productName}</p>
          <p className="text-brand-muted truncate text-sm">{t.app.tagline}</p>
        </div>
      </header>

      <main className="flex-1">
        <section
          aria-labelledby="status-title"
          className="border-brand-border bg-brand-surface rounded-brand border p-5 shadow-sm sm:p-6"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 id="status-title" className="text-xl font-semibold tracking-tight">
                {t.status.title}
              </h1>
              <p className="text-brand-muted mt-1 text-sm">{t.status.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={refreshing}
              className="bg-brand-primary text-brand-primary-contrast rounded-brand focus-visible:outline-brand-primary min-h-11 shrink-0 px-4 text-sm font-medium transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60"
            >
              {refreshing ? t.status.refreshing : t.status.refresh}
            </button>
          </div>

          <div aria-live="polite" className="mt-5">
            {state.kind === 'loading' ? (
              <p className="text-brand-muted animate-pulse py-6 text-center text-sm">{t.status.loading}</p>
            ) : (
              <>
                <p
                  className={`rounded-brand border px-3 py-2.5 text-sm font-medium ${BANNER_CLASS[summary.tone]}`}
                >
                  {summary.label}
                </p>

                {state.kind === 'error' ? (
                  <div className="py-5">
                    <p className="font-medium">{t.status.errorTitle}</p>
                    <p className="text-brand-muted mt-1 text-sm">{t.status.errorHint}</p>
                  </div>
                ) : (
                  <dl className="divide-brand-border mt-2 divide-y">
                    <StatusRow label={t.status.api} value={t.status.operational} tone="success" />
                    {dbStatus && (
                      <StatusRow label={t.status.database} value={dbStatus.label} tone={dbStatus.tone} />
                    )}
                    <StatusRow label={t.status.version} value={state.data.version} mono />
                    <StatusRow label={t.status.requestId} value={state.data.requestId} mono />
                    <StatusRow label={t.status.checkedAt} value={formatTimestamp(state.data.timestamp)} />
                  </dl>
                )}
              </>
            )}
          </div>
        </section>
      </main>

      <footer className="text-brand-muted pt-8 text-center text-xs">{t.footer.environment}</footer>
    </div>
  );
}
