import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  FolderKanban,
  Info,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';

import type { UserRole } from '../../shared/types';
import { AdminImportSection } from '../components/admin/AdminImportSection';
import { AdminProjectsSection } from '../components/admin/AdminProjectsSection';
import { es } from '../i18n/es';
import { getAdminPermissions, type AdminTabId } from '../lib/admin-helpers';
import { ApiClientError, apiClient } from '../lib/api-client';

interface AdminPageProps {
  readonly userRole: UserRole;
  readonly tenantName: string;
}

export function AdminPage({ userRole, tenantName }: AdminPageProps) {
  const qc = useQueryClient();
  const permissions = getAdminPermissions(userRole);
  const [activeTab, setActiveTab] = useState<AdminTabId>('projects');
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
      void qc.invalidateQueries({ queryKey: ['demo-users'] });
    },
    onError: (error) => {
      setSeedFeedback({
        type: 'error',
        message: error instanceof ApiClientError ? error.message : es.admin.demo.seedError,
      });
    },
  });

  const resolvedTab: AdminTabId = permissions.availableTabs.includes(activeTab) ? activeTab : 'projects';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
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
          <button
            type="button"
            onClick={() => {
              setSeedFeedback(null);
              seedMutation.mutate();
            }}
            disabled={seedMutation.isPending}
            className="border-brand-border bg-brand-surface text-brand-ink hover:border-brand-primary hover:text-brand-primary inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border px-3.5 text-xs font-medium shadow-sm transition-colors disabled:opacity-60"
          >
            {seedMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Database className="size-4" />
            )}
            {seedMutation.isPending ? es.admin.demo.seeding : es.admin.demo.seedButton}
          </button>
        )}
      </header>

      {/* Demo Seed Feedback */}
      {seedFeedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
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
        <div className="border-brand-border bg-brand-surface text-brand-muted flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs">
          <Info className="text-brand-primary mt-0.5 size-4 shrink-0" />
          <p>{es.admin.managerNotice}</p>
        </div>
      )}

      {/* Tabs (shown when multiple tabs available; MANAGER only sees Projects) */}
      {permissions.availableTabs.length > 1 && (
        <nav
          aria-label="Secciones de administración"
          className="border-brand-border bg-brand-surface inline-flex w-full rounded-2xl border p-1 shadow-sm sm:w-auto"
        >
          <button
            type="button"
            onClick={() => {
              setActiveTab('projects');
            }}
            className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors sm:flex-initial ${
              resolvedTab === 'projects'
                ? 'bg-brand-primary text-brand-primary-fg shadow-xs'
                : 'text-brand-muted hover:text-brand-ink'
            }`}
          >
            <FolderKanban className="size-4" />
            {es.admin.tabs.projects}
          </button>
          {permissions.canImportExcel && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('import');
              }}
              className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors sm:flex-initial ${
                resolvedTab === 'import'
                  ? 'bg-brand-primary text-brand-primary-fg shadow-xs'
                  : 'text-brand-muted hover:text-brand-ink'
              }`}
            >
              <FileSpreadsheet className="size-4" />
              {es.admin.tabs.import}
            </button>
          )}
        </nav>
      )}

      {/* Active Section */}
      {resolvedTab === 'import' && permissions.canImportExcel ? (
        <AdminImportSection tenantName={tenantName} />
      ) : (
        <AdminProjectsSection canIssueMagicLinks={permissions.canIssueMagicLinks} />
      )}
    </div>
  );
}
