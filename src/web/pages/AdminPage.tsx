import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  FolderKanban,
  Info,
  Loader2,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';

import type { UserRole } from '../../shared/types';
import { AdminImportSection } from '../components/admin/AdminImportSection';
import { AdminProjectsSection } from '../components/admin/AdminProjectsSection';
import { AdminReportsSection } from '../components/admin/AdminReportsSection';
import { es } from '../i18n/es';
import { getAdminPermissions, type AdminTabId } from '../lib/admin-helpers';
import { ApiClientError, apiClient } from '../lib/api-client';
import { useRouter } from '../lib/router-context';
import { useEvaluationStore } from '../stores/evaluation-store';

interface AdminPageProps {
  readonly userRole: UserRole;
  readonly tenantName: string;
}

export function AdminPage({ userRole, tenantName }: AdminPageProps) {
  const qc = useQueryClient();
  const { navigate } = useRouter();
  const resetEvaluations = useEvaluationStore((s) => s.reset);
  const permissions = getAdminPermissions(userRole);
  const [activeTab, setActiveTab] = useState<AdminTabId>('projects');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [seedFeedback, setSeedFeedback] = useState<{
    readonly type: 'success' | 'error';
    readonly message: string;
  } | null>(null);

  // Same demo-mode detection pattern as LoginPage: succeeds only when DEMO_MODE === "true".
  const demoCheckQuery = useQuery({
    queryKey: ['demo-users'],
    queryFn: () => apiClient.fetchDemoUsers(),
    retry: false,
    staleTime: 300_000,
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
      void qc.invalidateQueries({ queryKey: ['admin-project-report'] });
      void qc.invalidateQueries({ queryKey: ['admin-individual-report'] });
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

  const resolvedTab: AdminTabId = permissions.availableTabs.includes(activeTab) ? activeTab : 'projects';

  return (
    <div className="space-y-6">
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

        {demoCheckQuery.isSuccess && (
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

      {/* Demo Seed / Reset Feedback */}
      {seedFeedback && (
        <div
          role="status"
          className={`no-print flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
            seedFeedback.type === 'success'
              ? 'border-brand-success/30 bg-brand-success-bg text-brand-success'
              : 'border-brand-danger/30 bg-brand-danger-bg text-brand-danger'
          }`}
        >
          {seedFeedback.type === 'success' ? (
            <CheckCircle2 className="size-4 shrink-0" />
          ) : (
            <AlertCircle className="size-4 shrink-0" />
          )}
          <span>{seedFeedback.message}</span>
        </div>
      )}

      {/* Manager RBAC Scope Notice */}
      {userRole === 'MANAGER' && (
        <div className="no-print border-brand-border bg-brand-surface text-brand-muted flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs">
          <Info className="text-brand-primary mt-0.5 size-4 shrink-0" />
          <p>{es.admin.managerNotice}</p>
        </div>
      )}

      {/* Tabs (balanced 3-column grid on mobile, inline pill bar on desktop) */}
      {permissions.availableTabs.length > 1 && (
        <nav
          aria-label="Secciones de administración"
          className="no-print border-brand-border bg-brand-surface grid w-full grid-cols-3 gap-1 rounded-2xl border p-1 shadow-sm sm:inline-flex sm:w-auto"
        >
          <button
            type="button"
            onClick={() => {
              setActiveTab('projects');
            }}
            className={`inline-flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-1.5 text-[11px] leading-tight font-medium whitespace-nowrap transition-colors sm:min-h-11 sm:flex-row sm:gap-2 sm:px-4 sm:py-0 sm:text-sm ${
              resolvedTab === 'projects'
                ? 'bg-brand-primary text-brand-primary-fg shadow-xs'
                : 'text-brand-muted hover:text-brand-ink'
            }`}
          >
            <FolderKanban className="size-4 shrink-0" />
            <span>{es.admin.tabs.projects}</span>
          </button>
          {permissions.canViewReports && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('reports');
              }}
              className={`inline-flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-1.5 text-[11px] leading-tight font-medium whitespace-nowrap transition-colors sm:min-h-11 sm:flex-row sm:gap-2 sm:px-4 sm:py-0 sm:text-sm ${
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
                setActiveTab('import');
              }}
              className={`inline-flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-1.5 text-[11px] leading-tight font-medium whitespace-nowrap transition-colors sm:min-h-11 sm:flex-row sm:gap-2 sm:px-4 sm:py-0 sm:text-sm ${
                resolvedTab === 'import'
                  ? 'bg-brand-primary text-brand-primary-fg shadow-xs'
                  : 'text-brand-muted hover:text-brand-ink'
              }`}
            >
              <FileSpreadsheet className="size-4 shrink-0" />
              <span>{es.admin.tabs.import}</span>
            </button>
          )}
        </nav>
      )}

      {/* Active Section */}
      {resolvedTab === 'import' && permissions.canImportExcel ? (
        <AdminImportSection tenantName={tenantName} />
      ) : resolvedTab === 'reports' && permissions.canViewReports ? (
        <AdminReportsSection />
      ) : (
        <AdminProjectsSection canIssueMagicLinks={permissions.canIssueMagicLinks} />
      )}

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
