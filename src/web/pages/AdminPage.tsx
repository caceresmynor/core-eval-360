import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  FolderKanban,
  Info,
  Layers,
  Loader2,
  Palette,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';

import type { UserRole } from '../../shared/types';
import { fetchHealth } from '../api/health';
import { AdminBrandingSection } from '../components/admin/AdminBrandingSection';
import { AdminConsultancySection } from '../components/admin/AdminConsultancySection';
import { AdminImportSection } from '../components/admin/AdminImportSection';
import { AdminProjectsSection } from '../components/admin/AdminProjectsSection';
import { AdminQuestionnaireSection } from '../components/admin/AdminQuestionnaireSection';
import { AdminReportsSection } from '../components/admin/AdminReportsSection';
import { TOUR_HIGHLIGHT_CLASS, TOUR_TARGET_IDS } from '../components/help/walkthrough-steps';
import { WelcomeTourBanner } from '../components/help/WelcomeTourBanner';
import { useWalkthrough } from '../hooks/useWalkthrough';
import { es } from '../i18n/es';
import { getAdminPermissions, type AdminTabId } from '../lib/admin-helpers';
import { ApiClientError, apiClient, type AuthMeResponse } from '../lib/api-client';
import { useRouter } from '../lib/router-context';
import { useEvaluationStore } from '../stores/evaluation-store';

interface AdminPageProps {
  readonly userRole: UserRole;
  readonly isSuperadmin?: boolean;
  readonly tenantName: string;
  readonly brandBadgeText?: string | undefined;
  readonly activeTenantId?: string;
  readonly demoModeOverride?: boolean | undefined;
}

export function AdminPage({
  userRole,
  isSuperadmin = false,
  tenantName,
  brandBadgeText = '360',
  activeTenantId,
  demoModeOverride,
}: AdminPageProps) {
  const qc = useQueryClient();
  const { navigate } = useRouter();
  const walkthrough = useWalkthrough();
  const resetEvaluations = useEvaluationStore((s) => s.reset);
  const permissions = getAdminPermissions(userRole, isSuperadmin);
  const [activeTab, setActiveTab] = useState<AdminTabId>('projects');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [seedFeedback, setSeedFeedback] = useState<{
    readonly type: 'success' | 'error';
    readonly message: string;
  } | null>(null);

  useEffect(() => {
    if (seedFeedback?.type !== 'success') return undefined;
    const timerId = window.setTimeout(() => {
      setSeedFeedback(null);
    }, 4_000);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [seedFeedback]);

  const activeTourStep = walkthrough.activeTour === 'admin' ? walkthrough.currentStep : null;

  const handleSelectTab = (tab: AdminTabId) => {
    setActiveTab(tab);
    setSeedFeedback(null);
  };

  // Fail-closed: read demoMode from public /api/health so production never triggers 403 noise on /api/auth/demo-users.
  const healthQuery = useQuery({
    queryKey: ['app-health'],
    queryFn: ({ signal }) => fetchHealth(signal),
    enabled: demoModeOverride === undefined,
    retry: false,
    staleTime: 60_000,
  });

  const demoMode = demoModeOverride ?? healthQuery.data?.demoMode === true;

  const consultancyQuery = useQuery({
    queryKey: ['consultancy-tenants'],
    queryFn: () => apiClient.fetchConsultancyTenants(),
    enabled: permissions.canManageConsultancy,
    staleTime: 60_000,
  });

  const quickSwitchMutation = useMutation({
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
      void qc.invalidateQueries({ queryKey: ['consultancy-tenants'] });
      qc.removeQueries({ queryKey: ['admin-projects'] });
      qc.removeQueries({ queryKey: ['admin-project-detail'] });
      qc.removeQueries({ queryKey: ['admin-questionnaire'] });
      qc.removeQueries({ queryKey: ['admin-project-report'] });
      qc.removeQueries({ queryKey: ['admin-individual-report'] });
      qc.removeQueries({ queryKey: ['admin-branding'] });
      void qc.invalidateQueries({ queryKey: ['auth-me'] });
      setSeedFeedback({
        type: 'success',
        message: es.admin.consultancy.switchSuccess(res.activeTenantName),
      });
    },
    onError: (error) => {
      setSeedFeedback({
        type: 'error',
        message: error instanceof ApiClientError ? error.message : es.admin.consultancy.switchError,
      });
    },
  });

  const seedMutation = useMutation({
    mutationFn: () => apiClient.runDemoSeed(),
    onSuccess: (summary) => {
      setSeedFeedback({
        type: 'success',
        message: es.admin.demo.seedSuccess(
          summary.users.created,
          summary.projects.created,
          summary.assignments.created,
        ),
      });
      void qc.invalidateQueries({ queryKey: ['admin-projects'] });
      void qc.invalidateQueries({ queryKey: ['admin-project-detail'] });
      void qc.invalidateQueries({ queryKey: ['admin-questionnaire'] });
      void qc.invalidateQueries({ queryKey: ['admin-project-report'] });
      void qc.invalidateQueries({ queryKey: ['admin-individual-report'] });
      void qc.invalidateQueries({ queryKey: ['consultancy-tenants'] });
      void qc.invalidateQueries({ queryKey: ['demo-users'] });
    },
    onError: (error) => {
      setSeedFeedback({
        type: 'error',
        message: error instanceof ApiClientError ? error.message : es.admin.demo.seedError,
      });
    },
  });

  const resetMutation = useMutation({
    mutationFn: () => apiClient.resetDemoData(),
    onSuccess: () => {
      setConfirmResetOpen(false);
      resetEvaluations();
      qc.clear();
      navigate('/login', { replace: true });
    },
    onError: (error) => {
      setConfirmResetOpen(false);
      setSeedFeedback({
        type: 'error',
        message: error instanceof ApiClientError ? error.message : es.admin.demo.resetError,
      });
    },
  });

  const tourTab =
    activeTourStep?.adminTab && permissions.availableTabs.includes(activeTourStep.adminTab)
      ? activeTourStep.adminTab
      : null;
  const resolvedTab: AdminTabId =
    tourTab ?? (permissions.availableTabs.includes(activeTab) ? activeTab : 'projects');
  const currentTenantId = consultancyQuery.data?.activeTenantId ?? activeTenantId ?? '';
  const clientTenants = consultancyQuery.data?.tenants ?? [];

  const isConsultancyHighlighted = activeTourStep?.targetId === TOUR_TARGET_IDS.adminConsultancy;
  const activeSectionTourId = (() => {
    switch (resolvedTab) {
      case 'consultancy':
        return TOUR_TARGET_IDS.adminConsultancy;
      case 'questionnaire':
        return TOUR_TARGET_IDS.adminQuestionnaire;
      case 'branding':
        return TOUR_TARGET_IDS.adminBranding;
      case 'import':
        return TOUR_TARGET_IDS.adminImport;
      case 'reports':
        return TOUR_TARGET_IDS.adminReports;
      case 'projects':
        return TOUR_TARGET_IDS.adminProjects;
    }
  })();
  const isSectionHighlighted = activeTourStep?.targetId === activeSectionTourId;
  const showWelcomeBanner = !walkthrough.activeTour && walkthrough.adminStatus === 'pending';

  return (
    <div
      className={`space-y-6 print:space-y-0 ${
        walkthrough.activeTour === 'admin' ? 'pb-52 sm:pb-24 print:pb-0' : ''
      }`}
    >
      {/* Page Header */}
      <header className="no-print flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-brand-ink text-xl font-bold sm:text-2xl">{es.admin.title}</h1>
            <span className="border-brand-border bg-brand-surface text-brand-muted inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium">
              <ShieldCheck className="text-brand-primary size-3.5" />
              {userRole === 'ADMIN' ? es.roles.ADMIN : es.roles.MANAGER}
            </span>
          </div>
          <p className="text-brand-muted mt-1 text-sm">{es.admin.subtitle}</p>
        </div>

        {demoMode && (
          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <button
              type="button"
              onClick={() => {
                setSeedFeedback(null);
                seedMutation.mutate();
              }}
              disabled={seedMutation.isPending || resetMutation.isPending}
              className="border-brand-border bg-brand-surface text-brand-ink hover:border-brand-primary hover:text-brand-primary inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium whitespace-nowrap shadow-sm transition-colors disabled:opacity-60 sm:px-3.5"
            >
              {seedMutation.isPending ? (
                <Loader2 className="size-4 shrink-0 animate-spin" />
              ) : (
                <Database className="size-4 shrink-0" />
              )}
              <span>{seedMutation.isPending ? es.admin.demo.seeding : es.admin.demo.seedButton}</span>
            </button>

            {userRole === 'ADMIN' && (
              <button
                type="button"
                onClick={() => {
                  setSeedFeedback(null);
                  setConfirmResetOpen(true);
                }}
                disabled={seedMutation.isPending || resetMutation.isPending}
                className="border-brand-danger/40 bg-brand-surface text-brand-danger hover:bg-brand-danger-bg inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium whitespace-nowrap shadow-sm transition-colors disabled:opacity-60 sm:px-3.5"
              >
                {resetMutation.isPending ? (
                  <Loader2 className="size-4 shrink-0 animate-spin" />
                ) : (
                  <RotateCcw className="size-4 shrink-0" />
                )}
                <span>{resetMutation.isPending ? es.admin.demo.resetting : es.admin.demo.resetButton}</span>
              </button>
            )}
          </div>
        )}
      </header>

      {showWelcomeBanner && (
        <WelcomeTourBanner
          tourId="admin"
          onStart={() => {
            walkthrough.start('admin');
          }}
          onDismiss={() => {
            walkthrough.dismissWelcome('admin');
          }}
        />
      )}

      {/* Compact SuperAdmin Active Client Switcher */}
      {permissions.canManageConsultancy && clientTenants.length > 0 && (
        <div
          className={`no-print border-brand-primary/30 bg-brand-surface flex flex-col gap-2.5 rounded-2xl border px-4 py-3 shadow-xs sm:flex-row sm:items-center sm:justify-between ${
            isConsultancyHighlighted ? TOUR_HIGHLIGHT_CLASS : ''
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Building2 className="text-brand-primary size-4 shrink-0" />
            <label htmlFor="consultancy-tenant-switcher" className="text-brand-ink text-xs font-semibold">
              {es.admin.consultancy.switcherLabel}
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              id="consultancy-tenant-switcher"
              value={currentTenantId}
              disabled={quickSwitchMutation.isPending}
              onChange={(e) => {
                const nextId = e.target.value;
                if (nextId && nextId !== currentTenantId) {
                  setSeedFeedback(null);
                  quickSwitchMutation.mutate(nextId);
                }
              }}
              className="border-brand-border bg-brand-background text-brand-ink min-h-10 min-w-48 flex-1 rounded-xl border px-3 text-xs font-medium sm:flex-initial"
            >
              {clientTenants.map((tenant) => (
                <option key={tenant.id} value={tenant.id}>
                  {tenant.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                handleSelectTab('consultancy');
              }}
              className="border-brand-border bg-brand-background text-brand-ink hover:border-brand-primary hover:text-brand-primary inline-flex min-h-10 items-center justify-center rounded-xl border px-3 text-xs font-semibold whitespace-nowrap transition-colors"
            >
              {es.admin.consultancy.switcherManageButton}
            </button>
          </div>
        </div>
      )}

      {/* Demo Seed / Reset / Tenant Switch Feedback */}
      {seedFeedback && (
        <div
          role="status"
          className={`no-print flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm ${
            seedFeedback.type === 'success'
              ? 'border-brand-success/30 bg-brand-success-bg text-brand-success'
              : 'border-brand-danger/30 bg-brand-danger-bg text-brand-danger'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            {seedFeedback.type === 'success' ? (
              <CheckCircle2 className="size-4 shrink-0" />
            ) : (
              <AlertCircle className="size-4 shrink-0" />
            )}
            <span>{seedFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSeedFeedback(null);
            }}
            aria-label="Cerrar notificación"
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg opacity-75 transition-opacity hover:opacity-100 focus:outline-none"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* Manager RBAC Scope Notice */}
      {userRole === 'MANAGER' && (
        <div className="no-print border-brand-border bg-brand-surface text-brand-muted flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs">
          <Info className="text-brand-primary mt-0.5 size-4 shrink-0" />
          <p>{es.admin.managerNotice}</p>
        </div>
      )}

      {/* Tabs (2-col grid on mobile, inline pill bar on sm+) */}
      {permissions.availableTabs.length > 1 && (
        <nav
          aria-label="Secciones de administración"
          className="no-print border-brand-border bg-brand-surface grid w-full grid-cols-2 gap-1 rounded-2xl border p-1 shadow-sm sm:inline-flex sm:w-auto sm:flex-wrap"
        >
          <button
            type="button"
            onClick={() => {
              handleSelectTab('projects');
            }}
            className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium whitespace-nowrap transition-colors sm:px-4 sm:text-sm ${
              resolvedTab === 'projects'
                ? 'bg-brand-primary text-brand-primary-fg shadow-xs'
                : 'text-brand-muted hover:text-brand-ink'
            }`}
          >
            <FolderKanban className="size-4 shrink-0" />
            <span>{es.admin.tabs.projects}</span>
          </button>

          {permissions.canManageQuestionnaire && (
            <button
              type="button"
              onClick={() => {
                handleSelectTab('questionnaire');
              }}
              className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium whitespace-nowrap transition-colors sm:px-4 sm:text-sm ${
                resolvedTab === 'questionnaire'
                  ? 'bg-brand-primary text-brand-primary-fg shadow-xs'
                  : 'text-brand-muted hover:text-brand-ink'
              }`}
            >
              <Layers className="size-4 shrink-0" />
              <span>{es.admin.tabs.questionnaire}</span>
            </button>
          )}

          {permissions.canViewReports && (
            <button
              type="button"
              onClick={() => {
                handleSelectTab('reports');
              }}
              className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium whitespace-nowrap transition-colors sm:px-4 sm:text-sm ${
                resolvedTab === 'reports'
                  ? 'bg-brand-primary text-brand-primary-fg shadow-xs'
                  : 'text-brand-muted hover:text-brand-ink'
              }`}
            >
              <BarChart3 className="size-4 shrink-0" />
              <span>{es.admin.tabs.reports}</span>
            </button>
          )}

          {permissions.canImportExcel && (
            <button
              type="button"
              onClick={() => {
                handleSelectTab('import');
              }}
              className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium whitespace-nowrap transition-colors sm:px-4 sm:text-sm ${
                resolvedTab === 'import'
                  ? 'bg-brand-primary text-brand-primary-fg shadow-xs'
                  : 'text-brand-muted hover:text-brand-ink'
              }`}
            >
              <FileSpreadsheet className="size-4 shrink-0" />
              <span>{es.admin.tabs.import}</span>
            </button>
          )}

          {permissions.canManageBranding && (
            <button
              type="button"
              onClick={() => {
                handleSelectTab('branding');
              }}
              className={`${permissions.canManageConsultancy ? '' : 'col-span-2 sm:col-span-1 '}inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium whitespace-nowrap transition-colors sm:px-4 sm:text-sm ${
                resolvedTab === 'branding'
                  ? 'bg-brand-primary text-brand-primary-fg shadow-xs'
                  : 'text-brand-muted hover:text-brand-ink'
              }`}
            >
              <Palette className="size-4 shrink-0" />
              <span>{es.admin.tabs.branding}</span>
            </button>
          )}

          {permissions.canManageConsultancy && (
            <button
              type="button"
              onClick={() => {
                handleSelectTab('consultancy');
              }}
              className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium whitespace-nowrap transition-colors sm:px-4 sm:text-sm ${
                resolvedTab === 'consultancy'
                  ? 'bg-brand-primary text-brand-primary-fg shadow-xs'
                  : 'text-brand-muted hover:text-brand-ink'
              }`}
            >
              <Building2 className="size-4 shrink-0" />
              <span>{es.admin.tabs.consultancy}</span>
            </button>
          )}
        </nav>
      )}

      {/* Active Section */}
      <div
        data-tour-id={activeSectionTourId}
        className={`scroll-mt-36 sm:scroll-mt-28 ${isSectionHighlighted ? TOUR_HIGHLIGHT_CLASS : ''}`}
      >
        {resolvedTab === 'consultancy' && permissions.canManageConsultancy ? (
          <AdminConsultancySection />
        ) : resolvedTab === 'questionnaire' && permissions.canManageQuestionnaire ? (
          <AdminQuestionnaireSection key={currentTenantId} />
        ) : resolvedTab === 'branding' && permissions.canManageBranding ? (
          <AdminBrandingSection key={currentTenantId} />
        ) : resolvedTab === 'import' && permissions.canImportExcel ? (
          <AdminImportSection key={currentTenantId} tenantName={tenantName} />
        ) : resolvedTab === 'reports' && permissions.canViewReports ? (
          <AdminReportsSection key={currentTenantId} brandBadgeText={brandBadgeText} />
        ) : (
          <AdminProjectsSection
            key={currentTenantId}
            canIssueMagicLinks={permissions.canIssueMagicLinks}
            canManageProjects={permissions.canManageProjects}
          />
        )}
      </div>

      {/* Reset Demo Data Confirmation Modal */}
      {confirmResetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-demo-modal-title"
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="border-brand-border bg-brand-surface text-brand-text w-full max-w-md rounded-2xl border p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="bg-brand-danger-bg text-brand-danger flex size-10 shrink-0 items-center justify-center rounded-xl">
                <AlertTriangle className="size-5" />
              </div>
              <div>
                <h2 id="reset-demo-modal-title" className="text-base font-semibold">
                  {es.admin.demo.resetModalTitle}
                </h2>
                <p className="text-brand-muted mt-2 text-sm leading-relaxed">
                  {es.admin.demo.resetModalBody}
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  setConfirmResetOpen(false);
                }}
                disabled={resetMutation.isPending}
                className="border-brand-border bg-brand-surface text-brand-ink hover:bg-brand-background inline-flex min-h-11 items-center justify-center rounded-xl border px-4 text-sm font-medium transition-colors disabled:opacity-60"
              >
                {es.admin.demo.resetCancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  resetMutation.mutate();
                }}
                disabled={resetMutation.isPending}
                className="bg-brand-danger hover:opacity-90 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white transition-opacity disabled:opacity-60"
              >
                {resetMutation.isPending && <Loader2 className="size-4 animate-spin" />}
                {resetMutation.isPending ? es.admin.demo.resetting : es.admin.demo.resetConfirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
