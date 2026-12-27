import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

import type { HealthResponse } from '../../shared/types';
import { StatusRow, type Tone } from '../components/StatusRow';
import { useHealth, type HealthState } from '../hooks/use-health';
import { es } from '../i18n/es';
import { useRouter } from '../lib/router-context';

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

function bannerClass(tone: Tone): string {
  switch (tone) {
    case 'success':
      return 'border-brand-success/30 bg-brand-success/10 text-brand-success';
    case 'warning':
      return 'border-brand-warning/30 bg-brand-warning/10 text-brand-warning';
    case 'danger':
      return 'border-brand-danger/30 bg-brand-danger/10 text-brand-danger';
    case 'neutral':
      return 'border-brand-border bg-brand-surface text-brand-text';
  }
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'medium' }).format(date);
}

export function StatusPage({ standalone = false }: { readonly standalone?: boolean }) {
  const { state, refreshing, refresh } = useHealth();
  const { navigate } = useRouter();
  const [copiedId, setCopiedId] = useState(false);
  const summary = overall(state);
  const dbStatus = state.kind === 'ready' ? databaseStatus(state.data) : null;

  const handleCopyRequestId = async (requestId: string) => {
    try {
      await navigator.clipboard.writeText(requestId);
      setCopiedId(true);
      window.setTimeout(() => {
        setCopiedId(false);
      }, 2_000);
    } catch {
      // Clipboard API may be unavailable on non-HTTPS origins.
    }
  };

  return (
    <div
      className={
        standalone ? 'mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4 py-8 sm:px-6' : 'mx-auto max-w-2xl'
      }
    >
      {standalone && (
        <header className="flex items-center justify-between gap-3 pb-6">
          <div className="flex items-center gap-3">
            <div
              aria-hidden="true"
              className="bg-brand-primary text-brand-primary-contrast rounded-brand grid size-10 place-items-center text-sm font-bold"
            >
              360
            </div>
            <div>
              <p className="text-base leading-tight font-semibold">{t.app.productName}</p>
              <p className="text-brand-muted text-xs">{t.app.tagline}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              navigate('/login');
            }}
            className="border-brand-border text-brand-text hover:bg-brand-surface rounded-brand min-h-11 border px-3.5 text-sm font-medium"
          >
            {t.auth.title}
          </button>
        </header>
      )}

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
            onClick={() => {
              void refresh();
            }}
            disabled={refreshing}
            className="bg-brand-primary text-brand-primary-contrast rounded-brand min-h-11 shrink-0 px-4 text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-60"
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
                className={`rounded-brand border px-3 py-2.5 text-sm font-medium ${bannerClass(summary.tone)}`}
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
                  <StatusRow
                    label={t.status.requestId}
                    value={state.data.requestId}
                    mono
                    action={
                      <button
                        type="button"
                        onClick={() => {
                          void handleCopyRequestId(state.data.requestId);
                        }}
                        aria-label={copiedId ? t.status.copiedRequestId : t.status.copyRequestId}
                        title={copiedId ? t.status.copiedRequestId : t.status.copyRequestId}
                        className="border-brand-border bg-brand-background text-brand-muted hover:border-brand-primary hover:text-brand-primary inline-flex size-8 shrink-0 items-center justify-center rounded-lg border transition-colors"
                      >
                        {copiedId ? (
                          <Check className="text-brand-success size-3.5" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                      </button>
                    }
                  />
                  <StatusRow label={t.status.checkedAt} value={formatTimestamp(state.data.timestamp)} />
                </dl>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
