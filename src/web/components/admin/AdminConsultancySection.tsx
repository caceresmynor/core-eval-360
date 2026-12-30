import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Building2, CheckCircle2, Copy, Loader2, Plus, RefreshCw } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';

import { BRAND_THEME_PALETTES } from '../../../shared/constants';
import type { BrandThemePalette } from '../../../shared/types';
import { es } from '../../i18n/es';
import {
  ApiClientError,
  apiClient,
  type AuthMeResponse,
  type ConsultancyTenantSummaryDto,
} from '../../lib/api-client';

function getPaletteLabel(palette: BrandThemePalette): string {
  switch (palette) {
    case 'blue':
      return es.admin.branding.palettes.blue.name;
    case 'indigo':
      return es.admin.branding.palettes.indigo.name;
    case 'emerald':
      return es.admin.branding.palettes.emerald.name;
    case 'teal':
      return es.admin.branding.palettes.teal.name;
    case 'slate':
      return es.admin.branding.palettes.slate.name;
    case 'rose':
      return es.admin.branding.palettes.rose.name;
  }
}

const PALETTE_SWATCH_CLASSES: Record<BrandThemePalette, string> = {
  blue: 'bg-blue-600',
  indigo: 'bg-indigo-600',
  emerald: 'bg-emerald-600',
  teal: 'bg-teal-600',
  slate: 'bg-slate-700',
  rose: 'bg-rose-600',
};

interface AdminConsultancySectionProps {
  readonly onSwitchedTenant?: () => void;
}

export function AdminConsultancySection({ onSwitchedTenant }: AdminConsultancySectionProps) {
  const qc = useQueryClient();

  const [feedback, setFeedback] = useState<{
    readonly type: 'success' | 'error';
    readonly message: string;
  } | null>(null);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [clientName, setClientName] = useState('');
  const [clientSubtitle, setClientSubtitle] = useState('Evaluación 360°');
  const [clientBadge, setClientBadge] = useState('360');
  const [clientPalette, setClientPalette] = useState<BrandThemePalette>('blue');
  const [cloneSourceProjectId, setCloneSourceProjectId] = useState('');
  const [initialProjectName, setInitialProjectName] = useState('');

  const [crossProjectId, setCrossProjectId] = useState('');
  const [crossTargetTenantId, setCrossTargetTenantId] = useState('');
  const [crossNewProjectName, setCrossNewProjectName] = useState('');

  const tenantsQuery = useQuery({
    queryKey: ['consultancy-tenants'],
    queryFn: () => apiClient.fetchConsultancyTenants(),
  });

  const activeProjectsQuery = useQuery({
    queryKey: ['admin-projects'],
    queryFn: () => apiClient.fetchAdminProjects(),
  });

  const invalidateTenantScopedQueries = () => {
    void qc.invalidateQueries({ queryKey: ['consultancy-tenants'] });
    qc.removeQueries({ queryKey: ['admin-projects'] });
    qc.removeQueries({ queryKey: ['admin-project-detail'] });
    qc.removeQueries({ queryKey: ['admin-questionnaire'] });
    qc.removeQueries({ queryKey: ['admin-project-report'] });
    qc.removeQueries({ queryKey: ['admin-individual-report'] });
    qc.removeQueries({ queryKey: ['admin-branding'] });
    void qc.invalidateQueries({ queryKey: ['auth-me'] });
  };

  const switchMutation = useMutation({
    mutationFn: (tenantId: string) => apiClient.switchConsultancyTenant(tenantId),
    onSuccess: (res) => {
      if (res.tenant.branding) {
        document.documentElement.dataset['brandTheme'] = res.tenant.branding.themePalette;
      }
      qc.setQueryData<AuthMeResponse | undefined>(['auth-me'], (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          activeTenantId: res.activeTenantId,
          activeTenantName: res.activeTenantName,
          tenant: res.tenant,
        };
      });
      invalidateTenantScopedQueries();
      setFeedback({
        type: 'success',
        message: es.admin.consultancy.switchSuccess(res.activeTenantName),
      });
      onSwitchedTenant?.();
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : es.admin.consultancy.switchError,
      });
    },
  });

  const createMutation = useMutation({
    mutationFn: () => {
      const trimmedSub = clientSubtitle.trim();
      const trimmedBadge = clientBadge.trim();
      const trimmedInitProj = initialProjectName.trim();
      return apiClient.createConsultancyTenant({
        name: clientName.trim(),
        themePalette: clientPalette,
        ...(trimmedSub ? { subtitle: trimmedSub } : {}),
        ...(trimmedBadge ? { badgeText: trimmedBadge } : {}),
        ...(cloneSourceProjectId ? { cloneFromProjectId: cloneSourceProjectId } : {}),
        ...(cloneSourceProjectId && trimmedInitProj ? { initialProjectName: trimmedInitProj } : {}),
      });
    },
    onSuccess: (res) => {
      setClientName('');
      setClientSubtitle('Evaluación 360°');
      setClientBadge('360');
      setClientPalette('blue');
      setCloneSourceProjectId('');
      setInitialProjectName('');
      setShowCreateForm(false);
      void qc.invalidateQueries({ queryKey: ['consultancy-tenants'] });
      setFeedback({
        type: 'success',
        message: es.admin.consultancy.createSuccess(res.tenant.name, res.clonedProject !== null),
      });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : es.admin.consultancy.createError,
      });
    },
  });

  const cloneCrossMutation = useMutation({
    mutationFn: () =>
      apiClient.cloneProjectToTenant(crossProjectId, {
        targetTenantId: crossTargetTenantId,
        name: crossNewProjectName.trim(),
        status: 'DRAFT',
      }),
    onSuccess: (res) => {
      const targetName = tenantsQuery.data?.tenants.find((t) => t.id === crossTargetTenantId)?.name ?? '';
      setCrossNewProjectName('');
      void qc.invalidateQueries({ queryKey: ['consultancy-tenants'] });
      setFeedback({
        type: 'success',
        message: es.admin.consultancy.cloneCrossSuccess(res.project.name, targetName),
      });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : es.admin.consultancy.cloneCrossError,
      });
    },
  });

  const handleCreateSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (clientName.trim().length < 2) return;
    setFeedback(null);
    createMutation.mutate();
  };

  const handleCloneCrossSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!crossProjectId || !crossTargetTenantId || crossNewProjectName.trim().length < 2) return;
    setFeedback(null);
    cloneCrossMutation.mutate();
  };

  const tenants: readonly ConsultancyTenantSummaryDto[] = tenantsQuery.data?.tenants ?? [];
  const activeTenantId = tenantsQuery.data?.activeTenantId ?? '';
  const otherTenants = tenants.filter((t) => t.id !== activeTenantId);
  const sourceProjects = activeProjectsQuery.data?.projects ?? [];

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <section className="border-brand-border bg-brand-surface rounded-2xl border p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Building2 className="text-brand-primary size-5 shrink-0" />
              <h2 className="text-brand-ink text-lg font-bold">{es.admin.consultancy.title}</h2>
            </div>
            <p className="text-brand-muted mt-1 text-sm">{es.admin.consultancy.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setShowCreateForm((prev) => !prev);
            }}
            className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold whitespace-nowrap shadow-sm transition-colors"
          >
            <Plus className="size-4 shrink-0" />
            <span>{es.admin.consultancy.newClientButton}</span>
          </button>
        </div>

        {feedback && (
          <div
            role="status"
            className={`mt-4 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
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

        {/* New Client Form */}
        {showCreateForm && (
          <form
            onSubmit={handleCreateSubmit}
            className="border-brand-border bg-brand-background mt-5 space-y-4 rounded-xl border p-4 sm:p-5"
          >
            <div>
              <h3 className="text-brand-ink text-sm font-semibold">{es.admin.consultancy.newClientTitle}</h3>
              <p className="text-brand-muted mt-0.5 text-xs">{es.admin.consultancy.newClientSubtitle}</p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-brand-ink text-xs font-medium">
                  {es.admin.consultancy.clientNameLabel}
                </span>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={clientName}
                  onChange={(e) => {
                    setClientName(e.target.value);
                  }}
                  placeholder={es.admin.consultancy.clientNamePlaceholder}
                  className="border-brand-border bg-brand-surface text-brand-ink min-h-11 w-full rounded-xl border px-3 text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-brand-ink text-xs font-medium">
                  {es.admin.consultancy.clientSubtitleLabel}
                </span>
                <input
                  type="text"
                  maxLength={80}
                  value={clientSubtitle}
                  onChange={(e) => {
                    setClientSubtitle(e.target.value);
                  }}
                  placeholder={es.admin.consultancy.clientSubtitlePlaceholder}
                  className="border-brand-border bg-brand-surface text-brand-ink min-h-11 w-full rounded-xl border px-3 text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-brand-ink text-xs font-medium">
                  {es.admin.consultancy.clientBadgeLabel}
                </span>
                <input
                  type="text"
                  maxLength={4}
                  value={clientBadge}
                  onChange={(e) => {
                    setClientBadge(e.target.value);
                  }}
                  className="border-brand-border bg-brand-surface text-brand-ink min-h-11 w-full rounded-xl border px-3 text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-brand-ink text-xs font-medium">
                  {es.admin.consultancy.clientPaletteLabel}
                </span>
                <select
                  value={clientPalette}
                  onChange={(e) => {
                    setClientPalette(e.target.value as BrandThemePalette);
                  }}
                  className="border-brand-border bg-brand-surface text-brand-ink min-h-11 w-full rounded-xl border px-3 text-sm"
                >
                  {BRAND_THEME_PALETTES.map((palette) => (
                    <option key={palette} value={palette}>
                      {getPaletteLabel(palette)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {sourceProjects.length > 0 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-brand-ink text-xs font-medium">
                    {es.admin.consultancy.cloneSourceLabel}
                  </span>
                  <select
                    value={cloneSourceProjectId}
                    onChange={(e) => {
                      setCloneSourceProjectId(e.target.value);
                    }}
                    className="border-brand-border bg-brand-surface text-brand-ink min-h-11 w-full rounded-xl border px-3 text-sm"
                  >
                    <option value="">{es.admin.consultancy.cloneSourceNone}</option>
                    {sourceProjects.map((proj) => (
                      <option key={proj.id} value={proj.id}>
                        {proj.name}
                      </option>
                    ))}
                  </select>
                </label>

                {cloneSourceProjectId && (
                  <label className="block space-y-1">
                    <span className="text-brand-ink text-xs font-medium">
                      {es.admin.consultancy.initialProjectNameLabel}
                    </span>
                    <input
                      type="text"
                      maxLength={120}
                      value={initialProjectName}
                      onChange={(e) => {
                        setInitialProjectName(e.target.value);
                      }}
                      placeholder={es.admin.consultancy.initialProjectNamePlaceholder}
                      className="border-brand-border bg-brand-surface text-brand-ink min-h-11 w-full rounded-xl border px-3 text-sm"
                    />
                  </label>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowCreateForm(false);
                }}
                className="border-brand-border bg-brand-surface text-brand-ink hover:bg-brand-background min-h-11 rounded-xl border px-4 text-sm font-medium"
              >
                {es.admin.projects.cancel}
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending || clientName.trim().length < 2}
                className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
              >
                {createMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                <span>
                  {createMutation.isPending
                    ? es.admin.consultancy.creating
                    : es.admin.consultancy.createSubmit}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* Tenants List */}
        <div className="mt-5">
          {tenantsQuery.isLoading ? (
            <div className="text-brand-muted flex items-center gap-2 py-6 text-sm">
              <Loader2 className="size-4 animate-spin" />
              <span>{es.admin.consultancy.loading}</span>
            </div>
          ) : tenantsQuery.isError ? (
            <div className="border-brand-danger/30 bg-brand-danger-bg text-brand-danger flex items-center gap-2 rounded-xl border px-4 py-3 text-sm">
              <AlertCircle className="size-4 shrink-0" />
              <span>{es.admin.consultancy.loadError}</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {tenants.map((tenant) => (
                <div
                  key={tenant.id}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors ${
                    tenant.isActiveTenant
                      ? 'border-brand-primary bg-brand-primary/5'
                      : 'border-brand-border bg-brand-background'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span
                        className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white shadow-xs ${PALETTE_SWATCH_CLASSES[tenant.branding.themePalette]}`}
                      >
                        {tenant.branding.badgeText}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-brand-ink text-sm font-bold">{tenant.name}</h3>
                          {tenant.isActiveTenant && (
                            <span className="bg-brand-primary text-brand-primary-fg rounded-full px-2 py-0.5 text-[11px] font-semibold">
                              {es.admin.consultancy.activeBadge}
                            </span>
                          )}
                        </div>
                        <p className="text-brand-muted mt-0.5 text-xs">{tenant.branding.subtitle}</p>
                        <p className="text-brand-muted mt-1.5 text-xs font-medium">
                          {es.admin.consultancy.statsSummary(
                            tenant.metrics.projectCount,
                            tenant.metrics.userCount,
                            tenant.metrics.completedAssignments,
                            tenant.metrics.totalAssignments,
                          )}
                        </p>
                      </div>
                    </div>
                  </div>

                  {!tenant.isActiveTenant && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={switchMutation.isPending}
                        onClick={() => {
                          setFeedback(null);
                          switchMutation.mutate(tenant.id);
                        }}
                        className="border-brand-border bg-brand-surface text-brand-ink hover:border-brand-primary hover:text-brand-primary inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors disabled:opacity-60"
                      >
                        {switchMutation.isPending ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="size-3.5" />
                        )}
                        <span>{es.admin.consultancy.switchButton}</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Cross-Tenant Questionnaire Cloning */}
      <section className="border-brand-border bg-brand-surface rounded-2xl border p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-2">
          <Copy className="text-brand-primary size-5 shrink-0" />
          <h3 className="text-brand-ink text-base font-bold">{es.admin.consultancy.cloneCrossTitle}</h3>
        </div>
        <p className="text-brand-muted mt-1 text-xs">{es.admin.consultancy.cloneCrossSubtitle}</p>

        {otherTenants.length === 0 ? (
          <p className="text-brand-muted mt-4 text-sm">{es.admin.consultancy.noOtherTenants}</p>
        ) : sourceProjects.length === 0 ? (
          <p className="text-brand-muted mt-4 text-sm">{es.admin.consultancy.noSourceProjects}</p>
        ) : (
          <form onSubmit={handleCloneCrossSubmit} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block space-y-1">
              <span className="text-brand-ink text-xs font-medium">
                {es.admin.consultancy.cloneCrossProjectLabel}
              </span>
              <select
                required
                value={crossProjectId}
                onChange={(e) => {
                  setCrossProjectId(e.target.value);
                  const chosen = sourceProjects.find((p) => p.id === e.target.value);
                  if (chosen && crossNewProjectName.trim().length === 0) {
                    setCrossNewProjectName(chosen.name);
                  }
                }}
                className="border-brand-border bg-brand-background text-brand-ink min-h-11 w-full rounded-xl border px-3 text-sm"
              >
                <option value="">{es.admin.consultancy.cloneCrossProjectPlaceholder}</option>
                {sourceProjects.map((proj) => (
                  <option key={proj.id} value={proj.id}>
                    {proj.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-brand-ink text-xs font-medium">
                {es.admin.consultancy.cloneCrossTargetLabel}
              </span>
              <select
                required
                value={crossTargetTenantId}
                onChange={(e) => {
                  setCrossTargetTenantId(e.target.value);
                }}
                className="border-brand-border bg-brand-background text-brand-ink min-h-11 w-full rounded-xl border px-3 text-sm"
              >
                <option value="">{es.admin.consultancy.cloneCrossTargetPlaceholder}</option>
                {otherTenants.map((tenant) => (
                  <option key={tenant.id} value={tenant.id}>
                    {tenant.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-brand-ink text-xs font-medium">
                {es.admin.consultancy.cloneCrossNewNameLabel}
              </span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={crossNewProjectName}
                onChange={(e) => {
                  setCrossNewProjectName(e.target.value);
                }}
                placeholder={es.admin.consultancy.initialProjectNamePlaceholder}
                className="border-brand-border bg-brand-background text-brand-ink min-h-11 w-full rounded-xl border px-3 text-sm"
              />
            </label>

            <div className="flex justify-end sm:col-span-3">
              <button
                type="submit"
                disabled={
                  cloneCrossMutation.isPending ||
                  !crossProjectId ||
                  !crossTargetTenantId ||
                  crossNewProjectName.trim().length < 2
                }
                className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
              >
                {cloneCrossMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Copy className="size-4" />
                )}
                <span>{es.admin.consultancy.cloneCrossSubmit}</span>
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
