import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Check, CheckCircle2, Loader2, Palette, Sparkles } from 'lucide-react';
import { useState } from 'react';

import {
  DEFAULT_BRAND_BADGE_TEXT,
  DEFAULT_BRAND_SUBTITLE,
  DEFAULT_BRAND_THEME_PALETTE,
} from '../../../shared/branding';
import { BRAND_THEME_PALETTES } from '../../../shared/constants';
import type { BrandThemePalette, TenantBranding } from '../../../shared/types';
import { es } from '../../i18n/es';
import { ApiClientError, apiClient, type AuthMeResponse } from '../../lib/api-client';
import { applyBrandPalette } from '../../theme/brand';

function getPaletteCopy(palette: BrandThemePalette): { readonly name: string; readonly hint: string } {
  switch (palette) {
    case 'blue':
      return es.admin.branding.palettes.blue;
    case 'indigo':
      return es.admin.branding.palettes.indigo;
    case 'emerald':
      return es.admin.branding.palettes.emerald;
    case 'teal':
      return es.admin.branding.palettes.teal;
    case 'slate':
      return es.admin.branding.palettes.slate;
    case 'rose':
      return es.admin.branding.palettes.rose;
  }
}

const FALLBACK_BRANDING: TenantBranding = {
  organizationName: '',
  subtitle: DEFAULT_BRAND_SUBTITLE,
  badgeText: DEFAULT_BRAND_BADGE_TEXT,
  themePalette: DEFAULT_BRAND_THEME_PALETTE,
};

export function AdminBrandingSection() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<TenantBranding | null>(null);
  const [feedback, setFeedback] = useState<{
    readonly type: 'success' | 'error';
    readonly message: string;
  } | null>(null);

  const brandingQuery = useQuery({
    queryKey: ['admin-branding'],
    queryFn: () => apiClient.fetchTenantBranding(),
    staleTime: 30_000,
  });

  const current: TenantBranding = draft ?? brandingQuery.data?.branding ?? FALLBACK_BRANDING;
  const { organizationName, subtitle, badgeText, themePalette } = current;

  const updateDraft = (patch: Partial<TenantBranding>) => {
    setDraft({ ...current, ...patch });
  };

  const updateMutation = useMutation({
    mutationFn: () =>
      apiClient.updateTenantBranding({
        organizationName: organizationName.trim(),
        subtitle: subtitle.trim(),
        badgeText: badgeText.trim(),
        themePalette,
      }),
    onSuccess: ({ branding }) => {
      applyBrandPalette(branding.themePalette);
      setDraft(branding);
      setFeedback({ type: 'success', message: es.admin.branding.saveSuccess });

      // Update cached auth-me immediately so AppLayout header & subtitle reflect changes live.
      qc.setQueryData<AuthMeResponse | null>(['auth-me'], (cached) => {
        if (!cached) return cached;
        return {
          ...cached,
          tenant: {
            ...cached.tenant,
            name: branding.organizationName,
            branding,
          },
        };
      });
      qc.setQueryData(['admin-branding'], { branding });
      void qc.invalidateQueries({ queryKey: ['admin-project-report'] });
      void qc.invalidateQueries({ queryKey: ['admin-individual-report'] });
    },
    onError: (error) => {
      setFeedback({
        type: 'error',
        message: error instanceof ApiClientError ? error.message : es.admin.branding.saveError,
      });
    },
  });

  if (brandingQuery.isPending && !draft) {
    return (
      <div className="border-brand-border bg-brand-surface flex flex-col items-center justify-center rounded-2xl border px-6 py-16 text-center shadow-sm">
        <Loader2 className="text-brand-primary size-7 animate-spin" />
        <p className="text-brand-muted mt-3 text-sm">{es.admin.branding.loading}</p>
      </div>
    );
  }

  if (brandingQuery.isError && !draft) {
    return (
      <div className="border-brand-danger/30 bg-brand-danger-bg rounded-2xl border p-6 text-center">
        <AlertCircle className="text-brand-danger mx-auto size-8" />
        <p className="text-brand-danger mt-2 text-sm font-medium">
          {brandingQuery.error instanceof ApiClientError
            ? brandingQuery.error.message
            : es.admin.branding.loadError}
        </p>
      </div>
    );
  }

  const badgeValid = /^[A-Za-z0-9]{1,4}$/.test(badgeText.trim());
  const canSubmit =
    organizationName.trim().length >= 2 &&
    subtitle.trim().length >= 2 &&
    badgeValid &&
    !updateMutation.isPending;

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="border-brand-border bg-brand-surface rounded-2xl border p-4 shadow-sm sm:p-6">
        <h2 className="text-brand-ink flex items-center gap-2 text-lg font-semibold">
          <Palette className="text-brand-primary size-5" />
          {es.admin.branding.title}
        </h2>
        <p className="text-brand-muted mt-1 text-sm">{es.admin.branding.subtitle}</p>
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

      {/* Live Miniature Header Preview (CSP-safe via data-preview-palette) */}
      <section
        data-preview-palette={themePalette}
        className="border-brand-border bg-brand-surface rounded-2xl border p-4 shadow-sm sm:p-6"
      >
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Sparkles className="text-brand-primary size-4" />
          <span className="text-brand-ink">{es.admin.branding.previewTitle}</span>
        </div>
        <p className="text-brand-muted mt-1 text-xs">{es.admin.branding.previewHeaderHint}</p>

        <div className="border-brand-border bg-brand-background mt-3 rounded-xl border p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div
                aria-hidden="true"
                className="brand-preview-badge rounded-brand grid size-10 shrink-0 place-items-center text-sm font-bold tracking-tight"
              >
                {badgeText.trim() || '360'}
              </div>
              <div className="min-w-0">
                <p className="text-brand-ink truncate text-sm font-semibold">
                  {organizationName.trim() || 'Organización'}
                </p>
                <p className="text-brand-muted truncate text-xs">{subtitle.trim() || 'Evaluación 360°'}</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="brand-preview-pill rounded-full px-2.5 py-1 text-xs font-semibold">
                {es.admin.branding.previewBadgeSample}
              </span>
              <span className="brand-preview-badge rounded-lg px-3 py-1.5 text-xs font-semibold">
                {es.admin.branding.previewButtonSample}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Branding Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setFeedback(null);
          updateMutation.mutate();
        }}
        className="border-brand-border bg-brand-surface space-y-5 rounded-2xl border p-4 shadow-sm sm:p-6"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="branding-org-name" className="text-brand-muted mb-1 block text-xs font-medium">
              {es.admin.branding.organizationNameLabel}
            </label>
            <input
              id="branding-org-name"
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={organizationName}
              onChange={(e) => {
                updateDraft({ organizationName: e.target.value });
              }}
              placeholder={es.admin.branding.organizationNamePlaceholder}
              className="border-brand-border bg-brand-background text-brand-ink focus:border-brand-primary min-h-11 w-full rounded-xl border px-3 text-sm outline-none"
            />
          </div>

          <div>
            <label htmlFor="branding-subtitle" className="text-brand-muted mb-1 block text-xs font-medium">
              {es.admin.branding.subtitleLabel}
            </label>
            <input
              id="branding-subtitle"
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={subtitle}
              onChange={(e) => {
                updateDraft({ subtitle: e.target.value });
              }}
              placeholder={es.admin.branding.subtitlePlaceholder}
              className="border-brand-border bg-brand-background text-brand-ink focus:border-brand-primary min-h-11 w-full rounded-xl border px-3 text-sm outline-none"
            />
          </div>

          <div className="sm:max-w-xs">
            <label htmlFor="branding-badge" className="text-brand-muted mb-1 block text-xs font-medium">
              {es.admin.branding.badgeTextLabel}
            </label>
            <input
              id="branding-badge"
              type="text"
              required
              minLength={1}
              maxLength={4}
              value={badgeText}
              onChange={(e) => {
                updateDraft({ badgeText: e.target.value });
              }}
              placeholder={es.admin.branding.badgeTextPlaceholder}
              className="border-brand-border bg-brand-background text-brand-ink focus:border-brand-primary min-h-11 w-full rounded-xl border px-3 text-sm font-semibold uppercase outline-none"
            />
            <p className="text-brand-muted mt-1 text-[11px]">{es.admin.branding.badgeTextHint}</p>
          </div>
        </div>

        {/* 6 Corporate Palettes Grid */}
        <div>
          <p className="text-brand-muted mb-2 text-xs font-medium">{es.admin.branding.paletteLabel}</p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {BRAND_THEME_PALETTES.map((palette) => {
              const copy = getPaletteCopy(palette);
              const selected = themePalette === palette;
              return (
                <button
                  key={palette}
                  type="button"
                  data-preview-palette={palette}
                  onClick={() => {
                    updateDraft({ themePalette: palette });
                  }}
                  aria-pressed={selected}
                  className={`bg-brand-background flex min-h-14 items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all ${
                    selected
                      ? 'border-brand-primary ring-brand-primary/25 ring-2'
                      : 'border-brand-border hover:border-brand-primary/50'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="brand-preview-dot flex size-8 shrink-0 items-center justify-center rounded-lg text-white shadow-xs"
                  >
                    {selected && <Check className="size-4" />}
                  </span>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-brand-ink text-xs leading-snug font-semibold">{copy.name}</p>
                    <p className="text-brand-muted text-[11px] leading-snug">{copy.hint}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!canSubmit}
            className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors disabled:opacity-60"
          >
            {updateMutation.isPending && <Loader2 className="size-4 animate-spin" />}
            {updateMutation.isPending ? es.admin.branding.saving : es.admin.branding.saveButton}
          </button>
        </div>
      </form>
    </div>
  );
}
