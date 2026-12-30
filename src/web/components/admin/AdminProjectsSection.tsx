import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  CopyPlus,
  Download,
  ExternalLink,
  FolderKanban,
  KeyRound,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Scale,
  Send,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';

import {
  AGREEMENT_SCALE_LABELS_5,
  FREQUENCY_SCALE_LABELS_7,
  normalizeScaleLabels,
  VALID_SCALE_KEYS,
} from '../../../shared/scale-labels';
import type {
  AssignmentRelationship,
  PerspectiveWeights,
  ProjectStatus,
  ScaleLabels,
  WeightedPerspectiveKey,
} from '../../../shared/types';
import {
  DEFAULT_PERSPECTIVE_WEIGHTS,
  isValidPerspectiveWeights,
  PERSPECTIVE_WEIGHT_PRESETS,
} from '../../../shared/weights';
import { es } from '../../i18n/es';
import { computeGlobalAdminKpis, extractPendingEvaluators } from '../../lib/admin-helpers';
import {
  ApiClientError,
  apiClient,
  triggerBrowserDownload,
  type AdminAssignmentItemDto,
  type AdminProjectSummaryDto,
  type IssueProjectMagicLinksResponse,
} from '../../lib/api-client';

type AssignmentFilter = 'ALL' | 'PENDING' | 'COMPLETED';

interface AdminProjectsSectionProps {
  readonly canIssueMagicLinks: boolean;
  readonly canManageProjects?: boolean;
}

function getProjectStatusLabel(status: ProjectStatus): string {
  switch (status) {
    case 'DRAFT':
      return es.admin.projects.statusLabels.DRAFT;
    case 'ACTIVE':
      return es.admin.projects.statusLabels.ACTIVE;
    case 'CLOSED':
      return es.admin.projects.statusLabels.CLOSED;
  }
}

function getProjectStatusClasses(status: ProjectStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'border-brand-success/30 bg-brand-success-bg text-brand-success';
    case 'CLOSED':
      return 'border-brand-border bg-brand-background text-brand-muted';
    case 'DRAFT':
      return 'border-brand-warning/30 bg-brand-warning-bg text-brand-warning';
  }
}

function getRelationshipLabel(relationship: AssignmentRelationship): string {
  switch (relationship) {
    case 'SELF':
      return es.relationships.SELF;
    case 'MANAGER':
      return es.relationships.MANAGER;
    case 'PEER':
      return es.relationships.PEER;
    case 'DIRECT_REPORT':
      return es.relationships.DIRECT_REPORT;
    case 'OTHER':
      return es.relationships.OTHER;
  }
}

function formatDateTime(timestamp: number | null): string {
  if (timestamp === null) return es.admin.projects.notCompletedYet;
  return new Intl.DateTimeFormat('es', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(timestamp));
}

function sanitizeFilenameSlug(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug.length > 0 ? `${slug}-export.xlsx` : 'evaluacion-360-export.xlsx';
}

function presetLabel(id: 'balanced_50_30_20' | 'hierarchical_70_20_10' | 'equal'): string {
  switch (id) {
    case 'balanced_50_30_20':
      return es.admin.projects.weights.presetBalanced;
    case 'hierarchical_70_20_10':
      return es.admin.projects.weights.presetManagerHeavy;
    case 'equal':
      return es.admin.projects.weights.presetEqual;
  }
}

export function AdminProjectsSection({
  canIssueMagicLinks,
  canManageProjects = false,
}: AdminProjectsSectionProps) {
  const qc = useQueryClient();
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [assignmentFilter, setAssignmentFilter] = useState<AssignmentFilter>('ALL');
  const [assignmentsExpanded, setAssignmentsExpanded] = useState(true);
  const [exportingProjectId, setExportingProjectId] = useState<string | null>(null);
  const [exportFeedback, setExportFeedback] = useState<{
    readonly type: 'success' | 'error';
    readonly message: string;
  } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectDesc, setNewProjectDesc] = useState('');
  const [newProjectStatus, setNewProjectStatus] = useState<'DRAFT' | 'ACTIVE'>('ACTIVE');
  const [loadStandardTemplate, setLoadStandardTemplate] = useState(true);
  const [weightsDraft, setWeightsDraft] = useState<{
    readonly projectId: string;
    readonly weights: PerspectiveWeights;
  } | null>(null);
  const [weightsFeedback, setWeightsFeedback] = useState<{
    readonly type: 'success' | 'error';
    readonly message: string;
  } | null>(null);
  const [cloneOpenForProjectId, setCloneOpenForProjectId] = useState<string | null>(null);
  const [cloneName, setCloneName] = useState('');
  const [cloneDesc, setCloneDesc] = useState('');
  const [cloneStatus, setCloneStatus] = useState<'DRAFT' | 'ACTIVE'>('DRAFT');
  const [scaleLabelsDraft, setScaleLabelsDraft] = useState<{
    readonly projectId: string;
    readonly labels: Readonly<Record<string, string>>;
  } | null>(null);
  const [scaleLabelsFeedback, setScaleLabelsFeedback] = useState<{
    readonly type: 'success' | 'error';
    readonly message: string;
  } | null>(null);
  const [benchmarkGroupDraft, setBenchmarkGroupDraft] = useState<{
    readonly projectId: string;
    readonly value: string;
  } | null>(null);
  const [benchmarkGroupFeedback, setBenchmarkGroupFeedback] = useState<{
    readonly type: 'success' | 'error';
    readonly message: string;
  } | null>(null);
  const [selectedEmailEvaluatorIds, setSelectedEmailEvaluatorIds] = useState<{
    readonly projectId: string;
    readonly ids: readonly string[];
  } | null>(null);
  const [issuedResult, setIssuedResult] = useState<IssueProjectMagicLinksResponse | null>(null);
  const [distributionNotice, setDistributionNotice] = useState<string | null>(null);
  const [copiedEvaluatorId, setCopiedEvaluatorId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    readonly evaluatorId: string | null;
    readonly kind: 'email' | 'whatsapp' | 'copy';
  } | null>(null);

  const projectsQuery = useQuery({
    queryKey: ['admin-projects'],
    queryFn: () => apiClient.fetchAdminProjects(),
    staleTime: 15_000,
  });

  const createProjectMutation = useMutation({
    mutationFn: () =>
      apiClient.createAdminProject({
        name: newProjectName.trim(),
        description: newProjectDesc.trim() || null,
        status: newProjectStatus,
        loadStandardTemplate,
      }),
    onSuccess: (result) => {
      setCreateOpen(false);
      setNewProjectName('');
      setNewProjectDesc('');
      setNewProjectStatus('ACTIVE');
      setLoadStandardTemplate(true);
      setSelectedProjectId(result.project.id);
      setExportFeedback({
        type: 'success',
        message: es.admin.projects.createSuccess(
          result.project.name,
          result.templateLoaded.competenciesCreated,
          result.templateLoaded.questionsCreated,
        ),
      });
      void qc.invalidateQueries({ queryKey: ['admin-projects'] });
      void qc.invalidateQueries({ queryKey: ['admin-questionnaire'] });
      void qc.invalidateQueries({ queryKey: ['my-evaluations'] });
    },
    onError: (error) => {
      setExportFeedback({
        type: 'error',
        message: error instanceof ApiClientError ? error.message : es.admin.projects.createError,
      });
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: (vars: { readonly projectId: string; readonly status: ProjectStatus }) =>
      apiClient.updateAdminProject(vars.projectId, { status: vars.status }),
    onSuccess: (result) => {
      setExportFeedback({
        type: 'success',
        message: es.admin.projects.statusUpdated(getProjectStatusLabel(result.project.status)),
      });
      void qc.invalidateQueries({ queryKey: ['admin-projects'] });
      void qc.invalidateQueries({ queryKey: ['admin-project-detail', result.project.id] });
      void qc.invalidateQueries({ queryKey: ['my-evaluations'] });
    },
    onError: (error) => {
      setExportFeedback({
        type: 'error',
        message: error instanceof ApiClientError ? error.message : es.admin.projects.statusUpdateError,
      });
    },
  });

  const updateWeightsMutation = useMutation({
    mutationFn: (vars: { readonly projectId: string; readonly weights: PerspectiveWeights }) =>
      apiClient.updateAdminProject(vars.projectId, { weights: vars.weights }),
    onSuccess: (result) => {
      setWeightsDraft(null);
      setWeightsFeedback({
        type: 'success',
        message: es.admin.projects.weights.saveSuccess,
      });
      void qc.invalidateQueries({ queryKey: ['admin-projects'] });
      void qc.invalidateQueries({ queryKey: ['admin-project-detail', result.project.id] });
      void qc.invalidateQueries({ queryKey: ['admin-project-report'] });
      void qc.invalidateQueries({ queryKey: ['admin-individual-report'] });
    },
    onError: (error) => {
      setWeightsFeedback({
        type: 'error',
        message: error instanceof ApiClientError ? error.message : es.admin.projects.weights.saveError,
      });
    },
  });

  const cloneProjectMutation = useMutation({
    mutationFn: (vars: {
      readonly sourceProjectId: string;
      readonly name: string;
      readonly description: string | null;
      readonly status: 'DRAFT' | 'ACTIVE';
    }) =>
      apiClient.cloneAdminProject(vars.sourceProjectId, {
        name: vars.name,
        description: vars.description,
        status: vars.status,
      }),
    onSuccess: (result) => {
      setCloneOpenForProjectId(null);
      setCloneName('');
      setCloneDesc('');
      setCloneStatus('DRAFT');
      setSelectedProjectId(result.project.id);
      setExportFeedback({
        type: 'success',
        message: es.admin.projects.clone.success(
          result.project.name,
          result.cloned.competenciesCloned,
          result.cloned.behaviorsCloned,
          result.cloned.questionsCloned,
        ),
      });
      void qc.invalidateQueries({ queryKey: ['admin-projects'] });
      void qc.invalidateQueries({ queryKey: ['admin-questionnaire'] });
    },
    onError: (error) => {
      setExportFeedback({
        type: 'error',
        message: error instanceof ApiClientError ? error.message : es.admin.projects.clone.error,
      });
    },
  });

  const updateScaleLabelsMutation = useMutation({
    mutationFn: (vars: { readonly projectId: string; readonly scaleLabels: ScaleLabels | null }) =>
      apiClient.updateAdminProject(vars.projectId, { scaleLabels: vars.scaleLabels }),
    onSuccess: (result) => {
      setScaleLabelsDraft(null);
      setScaleLabelsFeedback({
        type: 'success',
        message: es.admin.projects.scaleLabels.saveSuccess,
      });
      void qc.invalidateQueries({ queryKey: ['admin-projects'] });
      void qc.invalidateQueries({ queryKey: ['admin-project-detail', result.project.id] });
      void qc.invalidateQueries({ queryKey: ['admin-questionnaire'] });
      void qc.invalidateQueries({ queryKey: ['my-evaluations'] });
    },
    onError: (error) => {
      setScaleLabelsFeedback({
        type: 'error',
        message: error instanceof ApiClientError ? error.message : es.admin.projects.scaleLabels.saveError,
      });
    },
  });

  const updateBenchmarkGroupMutation = useMutation({
    mutationFn: (vars: { readonly projectId: string; readonly benchmarkGroup: string | null }) =>
      apiClient.updateAdminProject(vars.projectId, { benchmarkGroup: vars.benchmarkGroup }),
    onSuccess: (result) => {
      setBenchmarkGroupDraft(null);
      setBenchmarkGroupFeedback({
        type: 'success',
        message: es.admin.projects.benchmarkGroup.saveSuccess,
      });
      void qc.invalidateQueries({ queryKey: ['admin-projects'] });
      void qc.invalidateQueries({ queryKey: ['admin-project-detail', result.project.id] });
      void qc.invalidateQueries({ queryKey: ['admin-project-report'] });
      void qc.invalidateQueries({ queryKey: ['admin-individual-report'] });
    },
    onError: (error) => {
      setBenchmarkGroupFeedback({
        type: 'error',
        message: error instanceof ApiClientError ? error.message : es.admin.projects.benchmarkGroup.saveError,
      });
    },
  });

  const projects: readonly AdminProjectSummaryDto[] = useMemo(
    () => projectsQuery.data?.projects ?? [],
    [projectsQuery.data],
  );

  const effectiveProjectId = useMemo(() => {
    if (selectedProjectId && projects.some((p) => p.id === selectedProjectId)) {
      return selectedProjectId;
    }
    return projects.at(0)?.id ?? null;
  }, [projects, selectedProjectId]);

  const projectDetailQuery = useQuery({
    queryKey: ['admin-project-detail', effectiveProjectId],
    queryFn: () => {
      if (!effectiveProjectId) {
        return Promise.reject(new Error('No project selected'));
      }
      return apiClient.fetchAdminProjectDetail(effectiveProjectId);
    },
    enabled: Boolean(effectiveProjectId),
    staleTime: 15_000,
  });

  const kpis = useMemo(() => computeGlobalAdminKpis(projects), [projects]);

  const filteredAssignments = useMemo<readonly AdminAssignmentItemDto[]>(() => {
    const all = projectDetailQuery.data?.assignments ?? [];
    if (assignmentFilter === 'PENDING') {
      return all.filter((item) => item.status === 'PENDING');
    }
    if (assignmentFilter === 'COMPLETED') {
      return all.filter((item) => item.status === 'COMPLETED');
    }
    return all;
  }, [assignmentFilter, projectDetailQuery.data]);

  const pendingEvaluators = useMemo(() => {
    const serverList = projectDetailQuery.data?.pendingEvaluators;
    if (serverList) {
      const deduped = new Map<
        string,
        {
          readonly id: string;
          readonly name: string;
          readonly email: string;
          readonly phone: string | null;
          readonly whatsappOnly: boolean;
          readonly pendingCount: number;
        }
      >();
      for (const item of serverList) {
        const existing = deduped.get(item.evaluatorId);
        if (!existing) {
          deduped.set(item.evaluatorId, {
            id: item.evaluatorId,
            name: item.evaluatorName,
            email: item.evaluatorEmail,
            phone: item.evaluatorPhone,
            whatsappOnly: item.whatsappOnly ?? false,
            pendingCount: item.pendingCount,
          });
        }
      }
      return [...deduped.values()];
    }
    return extractPendingEvaluators(projectDetailQuery.data?.assignments ?? []).map((item) => ({
      ...item,
      phone: null as string | null,
      whatsappOnly: false,
    }));
  }, [projectDetailQuery.data]);

  const emailEligiblePendingIds = useMemo(
    () => pendingEvaluators.filter((ev) => !ev.whatsappOnly).map((ev) => ev.id),
    [pendingEvaluators],
  );

  const effectiveSelectedEmailIds = useMemo(() => {
    const eligibleSet = new Set(emailEligiblePendingIds);
    if (selectedEmailEvaluatorIds?.projectId === effectiveProjectId) {
      return selectedEmailEvaluatorIds.ids.filter((id) => eligibleSet.has(id));
    }
    return emailEligiblePendingIds;
  }, [effectiveProjectId, emailEligiblePendingIds, selectedEmailEvaluatorIds]);

  const handleCopyLink = async (evaluatorId: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedEvaluatorId(evaluatorId);
      window.setTimeout(() => {
        setCopiedEvaluatorId((current) => (current === evaluatorId ? null : current));
      }, 2_000);
    } catch {
      // Clipboard API may be unavailable on non-HTTPS origins; user can still click Open.
    }
  };

  const issueLinksMutation = useMutation({
    mutationFn: (vars: {
      readonly projectId: string;
      readonly evaluatorId?: string;
      readonly evaluatorIds?: readonly string[];
      readonly channel: 'email' | 'whatsapp' | 'both';
      readonly isReminder: boolean;
      readonly actionKind: 'email' | 'whatsapp' | 'copy';
    }) =>
      apiClient.issueProjectMagicLinks(vars.projectId, {
        ...(vars.evaluatorId ? { evaluatorId: vars.evaluatorId } : {}),
        ...(vars.evaluatorIds && vars.evaluatorIds.length > 0 ? { evaluatorIds: vars.evaluatorIds } : {}),
        channel: vars.channel,
        isReminder: vars.isReminder,
      }),
    onSuccess: (data, vars) => {
      setIssuedResult(data);
      setPendingAction(null);
      const firstLink = data.links?.[0];

      if (vars.actionKind === 'whatsapp' && firstLink?.whatsappUrl) {
        setDistributionNotice(es.admin.magicLinks.resultSummaryWhatsapp(firstLink.evaluatorName));
        window.open(firstLink.whatsappUrl, '_blank', 'noopener,noreferrer');
      } else if (vars.actionKind === 'copy' && firstLink) {
        const urlToCopy = firstLink.magicLinkUrl ?? firstLink.previewUrl;
        if (urlToCopy) {
          void handleCopyLink(firstLink.evaluatorId, urlToCopy);
          setDistributionNotice(es.admin.magicLinks.resultSummaryCopied(firstLink.evaluatorName));
        }
      } else {
        setDistributionNotice(
          es.admin.magicLinks.resultSummaryEmail(
            data.sentCount ?? 0,
            data.previewCount ?? 0,
            data.failedCount ?? 0,
            data.skippedWhatsappOnlyCount ?? 0,
          ),
        );
      }
    },
    onError: () => {
      setPendingAction(null);
    },
  });

  const handleSelectProject = (projectId: string) => {
    setSelectedProjectId(projectId);
    setAssignmentFilter('ALL');
    setIssuedResult(null);
    setDistributionNotice(null);
    setExportFeedback(null);
    setWeightsDraft(null);
    setWeightsFeedback(null);
    setBenchmarkGroupDraft(null);
    setBenchmarkGroupFeedback(null);
    setSelectedEmailEvaluatorIds(null);
  };

  const handleExportProject = async (project: AdminProjectSummaryDto) => {
    setExportingProjectId(project.id);
    setExportFeedback(null);
    try {
      const { blob, filename } = await apiClient.downloadProjectExportXlsx(
        project.id,
        sanitizeFilenameSlug(project.name),
      );
      triggerBrowserDownload(blob, filename);
      setExportFeedback({
        type: 'success',
        message: es.admin.projects.exportSuccess(filename),
      });
    } catch (error) {
      const message = error instanceof ApiClientError ? error.message : es.admin.projects.exportError;
      setExportFeedback({ type: 'error', message });
    } finally {
      setExportingProjectId(null);
    }
  };

  if (projectsQuery.isPending) {
    return (
      <div className="border-brand-border bg-brand-surface flex flex-col items-center justify-center rounded-2xl border px-6 py-16 text-center shadow-sm">
        <Loader2 className="text-brand-primary size-7 animate-spin" />
        <p className="text-brand-muted mt-3 text-sm">{es.admin.projects.loading}</p>
      </div>
    );
  }

  if (projectsQuery.isError) {
    const errorMessage =
      projectsQuery.error instanceof ApiClientError
        ? projectsQuery.error.message
        : es.admin.projects.loadError;
    return (
      <div className="border-brand-danger/30 bg-brand-danger/5 rounded-2xl border p-6 text-center">
        <AlertCircle className="text-brand-danger mx-auto size-8" />
        <p className="text-brand-danger mt-2 text-sm font-medium">{errorMessage}</p>
        <button
          type="button"
          onClick={() => {
            void projectsQuery.refetch();
          }}
          className="border-brand-border bg-brand-surface text-brand-ink hover:bg-brand-bg mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors"
        >
          <RefreshCw className="size-4" />
          {es.admin.projects.retry}
        </button>
      </div>
    );
  }

  const createProjectForm = createOpen ? (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setExportFeedback(null);
        createProjectMutation.mutate();
      }}
      className="border-brand-primary/40 bg-brand-surface space-y-4 rounded-2xl border p-4 shadow-sm sm:p-5"
    >
      <div>
        <h3 className="text-brand-ink text-base font-semibold">{es.admin.projects.createModalTitle}</h3>
        <p className="text-brand-muted mt-0.5 text-xs">{es.admin.projects.createModalSubtitle}</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="new-project-name" className="text-brand-muted mb-1 block text-xs font-medium">
            {es.admin.projects.nameLabel}
          </label>
          <input
            id="new-project-name"
            type="text"
            required
            minLength={2}
            maxLength={160}
            value={newProjectName}
            onChange={(e) => {
              setNewProjectName(e.target.value);
            }}
            placeholder={es.admin.projects.namePlaceholder}
            className="border-brand-border bg-brand-background text-brand-ink focus:border-brand-primary min-h-11 w-full rounded-xl border px-3 text-sm outline-none"
          />
        </div>

        <div>
          <label htmlFor="new-project-status" className="text-brand-muted mb-1 block text-xs font-medium">
            {es.admin.projects.initialStatusLabel}
          </label>
          <select
            id="new-project-status"
            value={newProjectStatus}
            onChange={(e) => {
              setNewProjectStatus(e.target.value === 'DRAFT' ? 'DRAFT' : 'ACTIVE');
            }}
            className="border-brand-border bg-brand-background text-brand-ink focus:border-brand-primary min-h-11 w-full rounded-xl border px-3 text-sm outline-none"
          >
            <option value="ACTIVE">{es.admin.projects.statusLabels.ACTIVE}</option>
            <option value="DRAFT">{es.admin.projects.statusLabels.DRAFT}</option>
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="new-project-desc" className="text-brand-muted mb-1 block text-xs font-medium">
          {es.admin.projects.descriptionLabel}
        </label>
        <input
          id="new-project-desc"
          type="text"
          maxLength={1000}
          value={newProjectDesc}
          onChange={(e) => {
            setNewProjectDesc(e.target.value);
          }}
          placeholder={es.admin.projects.descriptionPlaceholder}
          className="border-brand-border bg-brand-background text-brand-ink focus:border-brand-primary min-h-11 w-full rounded-xl border px-3 text-sm outline-none"
        />
      </div>

      <label className="border-brand-border bg-brand-background flex cursor-pointer items-start gap-2.5 rounded-xl border p-3">
        <input
          type="checkbox"
          checked={loadStandardTemplate}
          onChange={(e) => {
            setLoadStandardTemplate(e.target.checked);
          }}
          className="mt-0.5 size-4 shrink-0 accent-blue-600"
        />
        <span className="min-w-0">
          <span className="text-brand-ink block text-xs font-semibold">
            {es.admin.projects.loadStandardTemplateLabel}
          </span>
          <span className="text-brand-muted mt-0.5 block text-[11px]">
            {es.admin.projects.loadStandardTemplateHint}
          </span>
        </span>
      </label>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={() => {
            setCreateOpen(false);
          }}
          disabled={createProjectMutation.isPending}
          className="border-brand-border bg-brand-surface text-brand-ink hover:bg-brand-background inline-flex min-h-11 items-center justify-center rounded-xl border px-4 text-sm font-medium disabled:opacity-60"
        >
          {es.admin.projects.cancel}
        </button>
        <button
          type="submit"
          disabled={createProjectMutation.isPending || newProjectName.trim().length < 2}
          className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
        >
          {createProjectMutation.isPending && <Loader2 className="size-4 animate-spin" />}
          {createProjectMutation.isPending ? es.admin.projects.creating : es.admin.projects.createSubmit}
        </button>
      </div>
    </form>
  ) : null;

  if (projects.length === 0) {
    return (
      <div className="space-y-4">
        {exportFeedback && (
          <div
            role="status"
            className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
              exportFeedback.type === 'success'
                ? 'border-brand-success/30 bg-brand-success-bg text-brand-success'
                : 'border-brand-danger/30 bg-brand-danger-bg text-brand-danger'
            }`}
          >
            {exportFeedback.type === 'success' ? (
              <CheckCircle2 className="size-4 shrink-0" />
            ) : (
              <AlertCircle className="size-4 shrink-0" />
            )}
            <span>{exportFeedback.message}</span>
          </div>
        )}

        {createProjectForm}

        <div className="border-brand-border bg-brand-surface rounded-2xl border px-6 py-12 text-center shadow-sm">
          <div className="bg-brand-primary/10 text-brand-primary mx-auto flex size-12 items-center justify-center rounded-2xl">
            <FolderKanban className="size-6" />
          </div>
          <h2 className="text-brand-ink mt-4 text-base font-semibold">{es.admin.projects.emptyTitle}</h2>
          <p className="text-brand-muted mx-auto mt-1.5 max-w-md text-sm">
            {es.admin.projects.emptyDescription}
          </p>
          {canManageProjects && !createOpen && (
            <button
              type="button"
              onClick={() => {
                setExportFeedback(null);
                setCreateOpen(true);
              }}
              className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover mt-5 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition-colors"
            >
              <Plus className="size-4" />
              {es.admin.projects.newProjectButton}
            </button>
          )}
        </div>
      </div>
    );
  }

  const detail = projectDetailQuery.data;

  return (
    <div className="space-y-6">
      {/* Global KPI Cards */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="border-brand-border bg-brand-surface rounded-2xl border p-4 shadow-sm">
          <p className="text-brand-muted text-xs font-medium">{es.admin.kpis.projects}</p>
          <p className="text-brand-ink mt-1 text-2xl font-bold">{kpis.totalProjects}</p>
          <p className="text-brand-muted mt-1 text-xs">{es.admin.kpis.activeProjects(kpis.activeProjects)}</p>
        </div>
        <div className="border-brand-border bg-brand-surface rounded-2xl border p-4 shadow-sm">
          <p className="text-brand-muted text-xs font-medium">{es.admin.kpis.totalAssignments}</p>
          <p className="text-brand-ink mt-1 text-2xl font-bold">{kpis.totalAssignments}</p>
          <p className="text-brand-muted mt-1 text-xs">
            {es.admin.kpis.pending}: {kpis.pendingAssignments}
          </p>
        </div>
        <div className="border-brand-border bg-brand-surface rounded-2xl border p-4 shadow-sm">
          <p className="text-brand-muted text-xs font-medium">{es.admin.kpis.completed}</p>
          <p className="text-brand-success mt-1 text-2xl font-bold">{kpis.completedAssignments}</p>
          <p className="text-brand-muted mt-1 text-xs">
            {es.admin.projects.assignmentsRatio(kpis.completedAssignments, kpis.totalAssignments)}
          </p>
        </div>
        <div className="border-brand-border bg-brand-surface rounded-2xl border p-4 shadow-sm">
          <p className="text-brand-muted text-xs font-medium">{es.admin.kpis.completionRate}</p>
          <p className="text-brand-primary mt-1 text-2xl font-bold">{kpis.completionRate}%</p>
          <progress
            value={kpis.completedAssignments}
            max={Math.max(1, kpis.totalAssignments)}
            className="brand-progress mt-2 h-2 w-full"
          />
        </div>
      </section>

      {exportFeedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
            exportFeedback.type === 'success'
              ? 'border-brand-success/30 bg-brand-success-bg text-brand-success'
              : 'border-brand-danger/30 bg-brand-danger-bg text-brand-danger'
          }`}
        >
          {exportFeedback.type === 'success' ? (
            <CheckCircle2 className="size-4 shrink-0" />
          ) : (
            <AlertCircle className="size-4 shrink-0" />
          )}
          <span>{exportFeedback.message}</span>
        </div>
      )}

      {createProjectForm}

      {/* Projects List */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-brand-ink text-sm font-semibold">{es.admin.projects.listTitle}</h2>
          {canManageProjects && !createOpen && (
            <button
              type="button"
              onClick={() => {
                setExportFeedback(null);
                setCreateOpen(true);
              }}
              className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors"
            >
              <Plus className="size-4" />
              {es.admin.projects.newProjectButton}
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {projects.map((project) => {
            const isSelected = project.id === effectiveProjectId;
            const isExporting = exportingProjectId === project.id;
            return (
              <div
                key={project.id}
                className={`bg-brand-surface rounded-2xl border p-4 shadow-sm transition-all ${
                  isSelected
                    ? 'border-brand-primary ring-brand-primary/20 ring-2'
                    : 'border-brand-border hover:border-brand-primary/50'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      handleSelectProject(project.id);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-brand-ink truncate text-base font-semibold">{project.name}</span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${getProjectStatusClasses(project.status)}`}
                      >
                        {getProjectStatusLabel(project.status)}
                      </span>
                    </div>
                    {project.description && (
                      <p className="text-brand-muted mt-1 line-clamp-2 text-xs">{project.description}</p>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      void handleExportProject(project);
                    }}
                    disabled={isExporting}
                    aria-label={`${es.admin.projects.exportButton} — ${project.name}`}
                    className="border-brand-border bg-brand-bg text-brand-ink hover:border-brand-primary hover:text-brand-primary inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors disabled:opacity-60"
                  >
                    {isExporting ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Download className="size-4" />
                    )}
                    <span className="hidden sm:inline">
                      {isExporting ? es.admin.projects.exporting : '.xlsx'}
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    handleSelectProject(project.id);
                  }}
                  className="mt-3 block w-full text-left"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-brand-muted">
                      {es.admin.projects.assignmentsRatio(
                        project.metrics.completedAssignments,
                        project.metrics.totalAssignments,
                      )}
                    </span>
                    <span className="text-brand-ink font-semibold">{project.metrics.completionRate}%</span>
                  </div>
                  <progress
                    value={project.metrics.completedAssignments}
                    max={Math.max(1, project.metrics.totalAssignments)}
                    className="brand-progress mt-1.5 h-2 w-full"
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Selected Project Detail */}
      {effectiveProjectId && (
        <section className="border-brand-border bg-brand-surface rounded-2xl border p-4 shadow-sm sm:p-6">
          {projectDetailQuery.isPending ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm">
              <Loader2 className="text-brand-primary size-5 animate-spin" />
              <span className="text-brand-muted">{es.admin.projects.detailLoading}</span>
            </div>
          ) : projectDetailQuery.isError || !detail ? (
            <div className="py-8 text-center">
              <p className="text-brand-danger text-sm font-medium">
                {projectDetailQuery.error instanceof ApiClientError
                  ? projectDetailQuery.error.message
                  : es.admin.projects.detailError}
              </p>
              <button
                type="button"
                onClick={() => {
                  void projectDetailQuery.refetch();
                }}
                className="border-brand-border bg-brand-bg text-brand-ink mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-medium"
              >
                <RefreshCw className="size-4" />
                {es.admin.projects.retry}
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Project Detail Header */}
              <div className="border-brand-border flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-brand-ink text-lg font-semibold">{detail.name}</h3>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${getProjectStatusClasses(detail.status)}`}
                    >
                      {getProjectStatusLabel(detail.status)}
                    </span>
                  </div>
                  {detail.description && <p className="text-brand-muted text-sm">{detail.description}</p>}
                  <p className="text-brand-muted text-xs">
                    {es.admin.projects.assignmentsRatio(
                      detail.metrics.completedAssignments,
                      detail.metrics.totalAssignments,
                    )}{' '}
                    · {detail.metrics.completionRate}%
                  </p>

                  {/* Quick Lifecycle Status Selector (ADMIN only) */}
                  {canManageProjects && (
                    <div className="pt-1">
                      <p className="text-brand-muted mb-1.5 text-[11px] font-medium">
                        {es.admin.projects.statusControlLabel}
                      </p>
                      <div
                        role="group"
                        aria-label={es.admin.projects.statusControlLabel}
                        className="border-brand-border bg-brand-background inline-grid grid-cols-3 gap-1 rounded-xl border p-1"
                      >
                        {(['DRAFT', 'ACTIVE', 'CLOSED'] as const).map((status) => {
                          const active = detail.status === status;
                          return (
                            <button
                              key={status}
                              type="button"
                              disabled={updateStatusMutation.isPending || active}
                              onClick={() => {
                                setExportFeedback(null);
                                updateStatusMutation.mutate({ projectId: detail.id, status });
                              }}
                              aria-pressed={active}
                              className={`min-h-9 rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors disabled:cursor-default ${
                                active
                                  ? 'bg-brand-primary text-brand-primary-fg shadow-xs'
                                  : 'text-brand-muted hover:text-brand-ink'
                              }`}
                            >
                              {getProjectStatusLabel(status)}
                            </button>
                          );
                        })}
                      </div>
                      {detail.status === 'CLOSED' && (
                        <p className="text-brand-muted mt-1.5 text-[11px]">
                          {es.admin.projects.closedNotice}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canManageProjects && (
                    <button
                      type="button"
                      onClick={() => {
                        setExportFeedback(null);
                        if (cloneOpenForProjectId === detail.id) {
                          setCloneOpenForProjectId(null);
                        } else {
                          setCloneOpenForProjectId(detail.id);
                          setCloneName(`${detail.name} (Copia)`);
                          setCloneDesc(detail.description ?? '');
                          setCloneStatus('DRAFT');
                        }
                      }}
                      className="border-brand-border bg-brand-background text-brand-ink hover:border-brand-primary hover:text-brand-primary inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors"
                    >
                      <CopyPlus className="size-4" />
                      {es.admin.projects.clone.button}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      void handleExportProject(detail);
                    }}
                    disabled={exportingProjectId === detail.id}
                    className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors disabled:opacity-60"
                  >
                    {exportingProjectId === detail.id ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Download className="size-4" />
                    )}
                    {exportingProjectId === detail.id
                      ? es.admin.projects.exporting
                      : es.admin.projects.exportButton}
                  </button>
                </div>
              </div>

              {/* Inline Clone Project Panel (ADMIN only) */}
              {canManageProjects && cloneOpenForProjectId === detail.id && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (cloneName.trim().length < 2) return;
                    cloneProjectMutation.mutate({
                      sourceProjectId: detail.id,
                      name: cloneName.trim(),
                      description: cloneDesc.trim() || null,
                      status: cloneStatus,
                    });
                  }}
                  className="border-brand-primary/30 bg-brand-accent-soft/30 space-y-3.5 rounded-2xl border p-4 sm:p-5"
                >
                  <div>
                    <h4 className="text-brand-ink flex items-center gap-2 text-sm font-semibold">
                      <CopyPlus className="text-brand-primary size-4" />
                      {es.admin.projects.clone.modalTitle}
                    </h4>
                    <p className="text-brand-muted mt-1 text-xs">{es.admin.projects.clone.modalSubtitle}</p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="clone-project-name"
                        className="text-brand-ink block text-xs font-medium"
                      >
                        {es.admin.projects.clone.nameLabel}
                      </label>
                      <input
                        id="clone-project-name"
                        type="text"
                        required
                        minLength={2}
                        maxLength={160}
                        value={cloneName}
                        onChange={(e) => {
                          setCloneName(e.target.value);
                        }}
                        placeholder={es.admin.projects.clone.namePlaceholder}
                        className="border-brand-border bg-brand-surface text-brand-ink focus:border-brand-primary mt-1 min-h-11 w-full rounded-xl border px-3 text-sm outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="clone-project-status"
                        className="text-brand-ink block text-xs font-medium"
                      >
                        {es.admin.projects.clone.initialStatusLabel}
                      </label>
                      <select
                        id="clone-project-status"
                        value={cloneStatus}
                        onChange={(e) => {
                          setCloneStatus(e.target.value === 'ACTIVE' ? 'ACTIVE' : 'DRAFT');
                        }}
                        className="border-brand-border bg-brand-surface text-brand-ink focus:border-brand-primary mt-1 min-h-11 w-full rounded-xl border px-3 text-sm outline-none"
                      >
                        <option value="DRAFT">{es.admin.projects.statusLabels.DRAFT}</option>
                        <option value="ACTIVE">{es.admin.projects.statusLabels.ACTIVE}</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="clone-project-desc" className="text-brand-ink block text-xs font-medium">
                      {es.admin.projects.clone.descriptionLabel}
                    </label>
                    <input
                      id="clone-project-desc"
                      type="text"
                      maxLength={1000}
                      value={cloneDesc}
                      onChange={(e) => {
                        setCloneDesc(e.target.value);
                      }}
                      className="border-brand-border bg-brand-surface text-brand-ink focus:border-brand-primary mt-1 min-h-11 w-full rounded-xl border px-3 text-sm outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCloneOpenForProjectId(null);
                      }}
                      className="border-brand-border bg-brand-surface text-brand-muted hover:text-brand-ink inline-flex min-h-10 items-center rounded-xl border px-3.5 text-xs font-medium"
                    >
                      {es.admin.projects.cancel}
                    </button>
                    <button
                      type="submit"
                      disabled={cloneProjectMutation.isPending || cloneName.trim().length < 2}
                      className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-60"
                    >
                      {cloneProjectMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                      {cloneProjectMutation.isPending
                        ? es.admin.projects.clone.cloning
                        : es.admin.projects.clone.submit}
                    </button>
                  </div>
                </form>
              )}

              {/* Perspective Weighting Editor (ADMIN only) */}
              {canManageProjects &&
                (() => {
                  const serverWeights = detail.weights ?? DEFAULT_PERSPECTIVE_WEIGHTS;
                  const activeWeights =
                    weightsDraft?.projectId === detail.id ? weightsDraft.weights : serverWeights;
                  const weightsSum =
                    Math.round(
                      (activeWeights.MANAGER + activeWeights.DIRECT_REPORT + activeWeights.PEER) * 100,
                    ) / 100;
                  const isValidWeights = isValidPerspectiveWeights(activeWeights);
                  const isDirty =
                    activeWeights.MANAGER !== serverWeights.MANAGER ||
                    activeWeights.DIRECT_REPORT !== serverWeights.DIRECT_REPORT ||
                    activeWeights.PEER !== serverWeights.PEER;
                  const wCopy = es.admin.projects.weights;

                  const setWeightField = (key: WeightedPerspectiveKey, rawValue: string) => {
                    const parsed = rawValue === '' ? 0 : Number(rawValue);
                    const safeValue = Number.isFinite(parsed) ? Math.max(0, Math.min(100, parsed)) : 0;
                    setWeightsFeedback(null);
                    setWeightsDraft({
                      projectId: detail.id,
                      weights: {
                        ...activeWeights,
                        [key]: safeValue,
                      },
                    });
                  };

                  return (
                    <div className="border-brand-border bg-brand-bg/60 space-y-3.5 rounded-2xl border p-4 sm:p-5">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <h4 className="text-brand-ink flex items-center gap-2 text-sm font-semibold">
                            <Scale className="text-brand-primary size-4" />
                            {wCopy.title}
                          </h4>
                          <p className="text-brand-muted mt-1 text-xs">{wCopy.subtitle}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-brand-muted sr-only">{wCopy.presetsLabel}</span>
                          {PERSPECTIVE_WEIGHT_PRESETS.map((preset) => {
                            const matches =
                              activeWeights.MANAGER === preset.weights.MANAGER &&
                              activeWeights.DIRECT_REPORT === preset.weights.DIRECT_REPORT &&
                              activeWeights.PEER === preset.weights.PEER;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => {
                                  setWeightsFeedback(null);
                                  setWeightsDraft({
                                    projectId: detail.id,
                                    weights: { ...preset.weights },
                                  });
                                }}
                                className={`min-h-9 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                                  matches
                                    ? 'border-brand-primary bg-brand-accent-soft text-brand-accent-text font-semibold'
                                    : 'border-brand-border bg-brand-surface text-brand-muted hover:border-brand-primary/50 hover:text-brand-ink'
                                }`}
                              >
                                {presetLabel(preset.id)}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        {(
                          [
                            { key: 'MANAGER' as const, label: wCopy.managerLabel, id: 'weight-manager' },
                            {
                              key: 'DIRECT_REPORT' as const,
                              label: wCopy.directReportLabel,
                              id: 'weight-direct-report',
                            },
                            { key: 'PEER' as const, label: wCopy.peerLabel, id: 'weight-peer' },
                          ] as const
                        ).map((field) => (
                          <div
                            key={field.key}
                            className="border-brand-border bg-brand-surface rounded-xl border p-3"
                          >
                            <label htmlFor={field.id} className="text-brand-muted block text-xs font-medium">
                              {field.label}
                            </label>
                            <div className="mt-1.5 flex items-center gap-1.5">
                              <input
                                id={field.id}
                                type="number"
                                min={0}
                                max={100}
                                step={1}
                                value={activeWeights[field.key]}
                                onChange={(e) => {
                                  setWeightField(field.key, e.target.value);
                                }}
                                className="border-brand-border bg-brand-background text-brand-ink focus:border-brand-primary min-h-10 w-full rounded-lg border px-3 text-sm font-semibold tabular-nums outline-none"
                              />
                              <span className="text-brand-muted text-sm font-semibold">%</span>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                                isValidWeights
                                  ? 'border-brand-success/30 bg-brand-success-bg text-brand-success'
                                  : 'border-brand-danger/30 bg-brand-danger-bg text-brand-danger'
                              }`}
                            >
                              {wCopy.sumLabel(weightsSum)}
                            </span>
                            {!isValidWeights && (
                              <span className="text-brand-danger text-xs font-medium">
                                {wCopy.sumInvalid}
                              </span>
                            )}
                          </div>
                          <p className="text-brand-muted text-[11px]">{wCopy.selfZeroNote}</p>
                        </div>

                        <button
                          type="button"
                          disabled={!isValidWeights || !isDirty || updateWeightsMutation.isPending}
                          onClick={() => {
                            setWeightsFeedback(null);
                            updateWeightsMutation.mutate({
                              projectId: detail.id,
                              weights: activeWeights,
                            });
                          }}
                          className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {updateWeightsMutation.isPending && <Loader2 className="size-3.5 animate-spin" />}
                          {updateWeightsMutation.isPending ? wCopy.saving : wCopy.saveButton}
                        </button>
                      </div>

                      {weightsFeedback && (
                        <div
                          role="status"
                          className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                            weightsFeedback.type === 'success'
                              ? 'border-brand-success/30 bg-brand-success-bg text-brand-success'
                              : 'border-brand-danger/30 bg-brand-danger-bg text-brand-danger'
                          }`}
                        >
                          {weightsFeedback.type === 'success' ? (
                            <CheckCircle2 className="size-4 shrink-0" />
                          ) : (
                            <AlertCircle className="size-4 shrink-0" />
                          )}
                          <span>{weightsFeedback.message}</span>
                        </div>
                      )}
                    </div>
                  );
                })()}

              {/* Custom Scale Labels Editor (ADMIN only) */}
              {canManageProjects &&
                (() => {
                  const serverLabels = detail.scaleLabels ?? {};
                  const activeLabels =
                    scaleLabelsDraft?.projectId === detail.id ? scaleLabelsDraft.labels : serverLabels;
                  const sCopy = es.admin.projects.scaleLabels;
                  const normalizedServer = JSON.stringify(normalizeScaleLabels(serverLabels));
                  const normalizedActive = JSON.stringify(normalizeScaleLabels(activeLabels));
                  const isDirty = normalizedServer !== normalizedActive;

                  const setLabelForKey = (key: string, value: string) => {
                    setScaleLabelsFeedback(null);
                    const nextEntries = VALID_SCALE_KEYS.map((k): [string, string] => [
                      k,
                      k === key ? value : (new Map(Object.entries(activeLabels)).get(k) ?? ''),
                    ]);
                    setScaleLabelsDraft({
                      projectId: detail.id,
                      labels: Object.fromEntries(nextEntries),
                    });
                  };

                  const activeMap = new Map(Object.entries(activeLabels));

                  return (
                    <div className="border-brand-border bg-brand-bg/60 space-y-3.5 rounded-2xl border p-4 sm:p-5">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <h4 className="text-brand-ink flex items-center gap-2 text-sm font-semibold">
                            <SlidersHorizontal className="text-brand-primary size-4" />
                            {sCopy.title}
                          </h4>
                          <p className="text-brand-muted mt-1 text-xs">{sCopy.subtitle}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-brand-muted sr-only">{sCopy.presetsLabel}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setScaleLabelsFeedback(null);
                              setScaleLabelsDraft({
                                projectId: detail.id,
                                labels: { ...FREQUENCY_SCALE_LABELS_7 },
                              });
                            }}
                            className="border-brand-border bg-brand-surface text-brand-muted hover:border-brand-primary/50 hover:text-brand-ink min-h-9 rounded-lg border px-2.5 text-xs font-medium transition-colors"
                          >
                            {sCopy.presetFrequency7}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setScaleLabelsFeedback(null);
                              setScaleLabelsDraft({
                                projectId: detail.id,
                                labels: { ...AGREEMENT_SCALE_LABELS_5 },
                              });
                            }}
                            className="border-brand-border bg-brand-surface text-brand-muted hover:border-brand-primary/50 hover:text-brand-ink min-h-9 rounded-lg border px-2.5 text-xs font-medium transition-colors"
                          >
                            {sCopy.presetAgreement5}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setScaleLabelsFeedback(null);
                              setScaleLabelsDraft({
                                projectId: detail.id,
                                labels: {},
                              });
                            }}
                            className="border-brand-border bg-brand-surface text-brand-muted hover:border-brand-danger/50 hover:text-brand-danger min-h-9 rounded-lg border px-2.5 text-xs font-medium transition-colors"
                          >
                            {sCopy.clearPreset}
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                        {VALID_SCALE_KEYS.map((level) => (
                          <div
                            key={level}
                            className="border-brand-border bg-brand-surface rounded-xl border p-2"
                          >
                            <label
                              htmlFor={`scale-label-${level}`}
                              className="text-brand-muted block text-[11px] font-semibold"
                            >
                              {sCopy.levelLabel(level)}
                            </label>
                            <input
                              id={`scale-label-${level}`}
                              type="text"
                              maxLength={48}
                              value={activeMap.get(level) ?? ''}
                              onChange={(e) => {
                                setLabelForKey(level, e.target.value);
                              }}
                              placeholder={sCopy.placeholder}
                              className="border-brand-border bg-brand-background text-brand-ink focus:border-brand-primary mt-1 min-h-9 w-full rounded-lg border px-2 text-xs outline-none"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-brand-muted text-[11px]">{sCopy.emptyHint}</p>
                        <button
                          type="button"
                          disabled={!isDirty || updateScaleLabelsMutation.isPending}
                          onClick={() => {
                            setScaleLabelsFeedback(null);
                            updateScaleLabelsMutation.mutate({
                              projectId: detail.id,
                              scaleLabels: normalizeScaleLabels(activeLabels),
                            });
                          }}
                          className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {updateScaleLabelsMutation.isPending && (
                            <Loader2 className="size-3.5 animate-spin" />
                          )}
                          {updateScaleLabelsMutation.isPending ? sCopy.saving : sCopy.saveButton}
                        </button>
                      </div>

                      {scaleLabelsFeedback && (
                        <div
                          role="status"
                          className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                            scaleLabelsFeedback.type === 'success'
                              ? 'border-brand-success/30 bg-brand-success-bg text-brand-success'
                              : 'border-brand-danger/30 bg-brand-danger-bg text-brand-danger'
                          }`}
                        >
                          {scaleLabelsFeedback.type === 'success' ? (
                            <CheckCircle2 className="size-4 shrink-0" />
                          ) : (
                            <AlertCircle className="size-4 shrink-0" />
                          )}
                          <span>{scaleLabelsFeedback.message}</span>
                        </div>
                      )}
                    </div>
                  );
                })()}

              {/* Historical Benchmark Group Editor (ADMIN only) */}
              {canManageProjects &&
                (() => {
                  const bCopy = es.admin.projects.benchmarkGroup;
                  const serverGroup = detail.benchmarkGroup ?? '';
                  const activeValue =
                    benchmarkGroupDraft?.projectId === detail.id ? benchmarkGroupDraft.value : serverGroup;
                  const normalizedServer = serverGroup.trim();
                  const normalizedActive = activeValue.trim();
                  const isDirty = normalizedServer !== normalizedActive;

                  return (
                    <div className="border-brand-border bg-brand-bg/60 space-y-3 rounded-2xl border p-4 sm:p-5">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <h4 className="text-brand-ink flex items-center gap-2 text-sm font-semibold">
                            <Scale className="text-brand-primary size-4" />
                            {bCopy.title}
                          </h4>
                          <p className="text-brand-muted mt-1 text-xs">{bCopy.subtitle}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setBenchmarkGroupFeedback(null);
                              setBenchmarkGroupDraft({
                                projectId: detail.id,
                                value: bCopy.presetStandard,
                              });
                            }}
                            className="border-brand-border bg-brand-surface text-brand-muted hover:border-brand-primary/50 hover:text-brand-ink min-h-9 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition-colors"
                          >
                            {bCopy.presetStandard}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setBenchmarkGroupFeedback(null);
                              setBenchmarkGroupDraft({
                                projectId: detail.id,
                                value: '',
                              });
                            }}
                            className="border-brand-border bg-brand-surface text-brand-muted hover:border-brand-danger/50 hover:text-brand-danger min-h-9 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap transition-colors"
                          >
                            {bCopy.clearButton}
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <label htmlFor="project-benchmark-group" className="sr-only">
                          {bCopy.inputLabel}
                        </label>
                        <input
                          id="project-benchmark-group"
                          type="text"
                          maxLength={80}
                          value={activeValue}
                          onChange={(e) => {
                            setBenchmarkGroupFeedback(null);
                            setBenchmarkGroupDraft({
                              projectId: detail.id,
                              value: e.target.value,
                            });
                          }}
                          placeholder={bCopy.placeholder}
                          className="border-brand-border bg-brand-surface text-brand-ink focus:border-brand-primary min-h-10 flex-1 rounded-xl border px-3 text-sm outline-none"
                        />
                        <button
                          type="button"
                          disabled={!isDirty || updateBenchmarkGroupMutation.isPending}
                          onClick={() => {
                            setBenchmarkGroupFeedback(null);
                            updateBenchmarkGroupMutation.mutate({
                              projectId: detail.id,
                              benchmarkGroup: normalizedActive.length > 0 ? normalizedActive : null,
                            });
                          }}
                          className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {updateBenchmarkGroupMutation.isPending && (
                            <Loader2 className="size-3.5 animate-spin" />
                          )}
                          {updateBenchmarkGroupMutation.isPending ? bCopy.saving : bCopy.saveButton}
                        </button>
                      </div>

                      {benchmarkGroupFeedback && (
                        <div
                          role="status"
                          className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                            benchmarkGroupFeedback.type === 'success'
                              ? 'border-brand-success/30 bg-brand-success-bg text-brand-success'
                              : 'border-brand-danger/30 bg-brand-danger-bg text-brand-danger'
                          }`}
                        >
                          {benchmarkGroupFeedback.type === 'success' ? (
                            <CheckCircle2 className="size-4 shrink-0" />
                          ) : (
                            <AlertCircle className="size-4 shrink-0" />
                          )}
                          <span>{benchmarkGroupFeedback.message}</span>
                        </div>
                      )}
                    </div>
                  );
                })()}

              {/* Distribution & Reminders Center (ADMIN only — placed BEFORE assignments for quick action) */}
              {canIssueMagicLinks && (
                <div className="border-brand-border bg-brand-bg/60 rounded-2xl border p-4 sm:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h4 className="text-brand-ink flex items-center gap-2 text-sm font-semibold">
                        <KeyRound className="text-brand-primary size-4" />
                        {es.admin.magicLinks.title}
                      </h4>
                      <p className="text-brand-muted mt-1 text-xs">{es.admin.magicLinks.subtitle}</p>
                      {pendingEvaluators.length > 0 && (
                        <p className="text-brand-primary mt-1.5 text-xs font-semibold">
                          {es.admin.magicLinks.pendingSummary(pendingEvaluators.length)}
                        </p>
                      )}
                    </div>

                    {emailEligiblePendingIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (effectiveSelectedEmailIds.length === 0) return;
                          setDistributionNotice(null);
                          setPendingAction({ evaluatorId: null, kind: 'email' });
                          issueLinksMutation.mutate({
                            projectId: detail.id,
                            evaluatorIds: effectiveSelectedEmailIds,
                            channel: 'email',
                            isReminder: true,
                            actionKind: 'email',
                          });
                        }}
                        disabled={issueLinksMutation.isPending || effectiveSelectedEmailIds.length === 0}
                        className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors disabled:opacity-60"
                      >
                        {issueLinksMutation.isPending && pendingAction?.evaluatorId === null ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Send className="size-4" />
                        )}
                        {issueLinksMutation.isPending && pendingAction?.evaluatorId === null
                          ? es.admin.magicLinks.sendingReminders
                          : effectiveSelectedEmailIds.length < emailEligiblePendingIds.length
                            ? es.admin.magicLinks.sendRemindersSelected(effectiveSelectedEmailIds.length)
                            : es.admin.magicLinks.sendRemindersEmailAll}
                      </button>
                    )}
                  </div>

                  {detail.metrics.totalAssignments === 0 ? (
                    <p className="text-brand-muted mt-3 flex items-center gap-2 text-xs font-medium">
                      <AlertCircle className="size-4 shrink-0" />
                      {es.admin.magicLinks.noAssignmentsLoaded}
                    </p>
                  ) : pendingEvaluators.length === 0 ? (
                    <p className="text-brand-success mt-3 flex items-center gap-2 text-xs font-medium">
                      <CheckCircle2 className="size-4 shrink-0" />
                      {es.admin.magicLinks.noPendingEvaluators}
                    </p>
                  ) : (
                    <div className="mt-4 space-y-2.5">
                      {emailEligiblePendingIds.length > 0 && (
                        <div className="border-brand-border bg-brand-surface flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs">
                          <label className="text-brand-ink flex cursor-pointer items-center gap-2 font-medium">
                            <input
                              type="checkbox"
                              checked={
                                emailEligiblePendingIds.length > 0 &&
                                effectiveSelectedEmailIds.length === emailEligiblePendingIds.length
                              }
                              onChange={(e) => {
                                setSelectedEmailEvaluatorIds({
                                  projectId: detail.id,
                                  ids: e.target.checked ? emailEligiblePendingIds : [],
                                });
                              }}
                              className="size-4 shrink-0 accent-blue-600"
                            />
                            <span>{es.admin.magicLinks.selectAllEmail}</span>
                          </label>
                          <span className="text-brand-muted text-[11px]">
                            {es.admin.magicLinks.selectedCountLabel(
                              effectiveSelectedEmailIds.length,
                              emailEligiblePendingIds.length,
                            )}
                          </span>
                        </div>
                      )}

                      {pendingEvaluators.map((evaluator) => {
                        const isBusyWhatsapp =
                          issueLinksMutation.isPending &&
                          pendingAction?.evaluatorId === evaluator.id &&
                          pendingAction.kind === 'whatsapp';
                        const isBusyEmail =
                          issueLinksMutation.isPending &&
                          pendingAction?.evaluatorId === evaluator.id &&
                          pendingAction.kind === 'email';
                        const isBusyCopy =
                          issueLinksMutation.isPending &&
                          pendingAction?.evaluatorId === evaluator.id &&
                          pendingAction.kind === 'copy';
                        const isCopied = copiedEvaluatorId === evaluator.id;
                        const isSelectedForEmail =
                          !evaluator.whatsappOnly && effectiveSelectedEmailIds.includes(evaluator.id);

                        return (
                          <div
                            key={evaluator.id}
                            className="border-brand-border bg-brand-surface flex flex-col gap-3 rounded-xl border p-3.5 lg:flex-row lg:items-center lg:justify-between"
                          >
                            <div className="flex min-w-0 items-start gap-2.5">
                              {!evaluator.whatsappOnly && (
                                <input
                                  type="checkbox"
                                  aria-label={`Seleccionar a ${evaluator.name} para recordatorio por correo`}
                                  checked={isSelectedForEmail}
                                  onChange={(e) => {
                                    const nextIds = e.target.checked
                                      ? [...new Set([...effectiveSelectedEmailIds, evaluator.id])]
                                      : effectiveSelectedEmailIds.filter((id) => id !== evaluator.id);
                                    setSelectedEmailEvaluatorIds({
                                      projectId: detail.id,
                                      ids: nextIds,
                                    });
                                  }}
                                  className="mt-0.5 size-4 shrink-0 accent-blue-600"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-brand-ink flex items-center gap-1.5 truncate text-xs font-semibold">
                                    <Users className="text-brand-muted size-3.5 shrink-0" />
                                    <span className="truncate">{evaluator.name}</span>
                                  </p>
                                  <span className="bg-brand-warning-bg text-brand-warning rounded-full px-2 py-0.5 text-[11px] font-medium">
                                    {es.admin.magicLinks.pendingCount(evaluator.pendingCount)}
                                  </span>
                                  {evaluator.whatsappOnly && (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-100">
                                      <MessageCircle className="size-3 shrink-0" />
                                      {es.admin.magicLinks.whatsappOnlyBadge}
                                    </span>
                                  )}
                                </div>
                                <div className="text-brand-muted mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                                  <span className="truncate">
                                    {evaluator.whatsappOnly
                                      ? es.admin.magicLinks.whatsappOnlyBadge
                                      : evaluator.email}
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <Phone className="size-3 shrink-0" />
                                    {evaluator.phone ?? es.admin.magicLinks.noPhoneBadge}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setDistributionNotice(null);
                                  setPendingAction({ evaluatorId: evaluator.id, kind: 'whatsapp' });
                                  issueLinksMutation.mutate({
                                    projectId: detail.id,
                                    evaluatorId: evaluator.id,
                                    channel: 'whatsapp',
                                    isReminder: true,
                                    actionKind: 'whatsapp',
                                  });
                                }}
                                disabled={issueLinksMutation.isPending}
                                className="border-brand-success/40 bg-brand-success-bg text-brand-success hover:opacity-90 inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-opacity disabled:opacity-60"
                              >
                                {isBusyWhatsapp ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <MessageCircle className="size-3.5" />
                                )}
                                {es.admin.magicLinks.whatsappAction}
                              </button>

                              <button
                                type="button"
                                title={
                                  evaluator.whatsappOnly
                                    ? es.admin.magicLinks.whatsappOnlyEmailDisabled
                                    : undefined
                                }
                                onClick={() => {
                                  if (evaluator.whatsappOnly) return;
                                  setDistributionNotice(null);
                                  setPendingAction({ evaluatorId: evaluator.id, kind: 'email' });
                                  issueLinksMutation.mutate({
                                    projectId: detail.id,
                                    evaluatorId: evaluator.id,
                                    channel: 'email',
                                    isReminder: true,
                                    actionKind: 'email',
                                  });
                                }}
                                disabled={issueLinksMutation.isPending || evaluator.whatsappOnly}
                                className="border-brand-border bg-brand-bg text-brand-ink hover:border-brand-primary hover:text-brand-primary inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45"
                              >
                                {isBusyEmail ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <Mail className="size-3.5" />
                                )}
                                {es.admin.magicLinks.emailAction}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setDistributionNotice(null);
                                  setPendingAction({ evaluatorId: evaluator.id, kind: 'copy' });
                                  issueLinksMutation.mutate({
                                    projectId: detail.id,
                                    evaluatorId: evaluator.id,
                                    channel: 'whatsapp',
                                    isReminder: true,
                                    actionKind: 'copy',
                                  });
                                }}
                                disabled={issueLinksMutation.isPending}
                                className="border-brand-border bg-brand-bg text-brand-ink hover:border-brand-primary hover:text-brand-primary inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors disabled:opacity-60"
                              >
                                {isBusyCopy ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : isCopied ? (
                                  <Check className="text-brand-success size-3.5" />
                                ) : (
                                  <Copy className="size-3.5" />
                                )}
                                {isCopied ? es.admin.magicLinks.copiedAction : es.admin.magicLinks.copyAction}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {issueLinksMutation.isError && (
                    <div className="border-brand-danger/30 bg-brand-danger-bg text-brand-danger mt-4 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs">
                      <AlertCircle className="size-4 shrink-0" />
                      <span>
                        {issueLinksMutation.error instanceof ApiClientError
                          ? issueLinksMutation.error.message
                          : es.admin.magicLinks.issueError}
                      </span>
                    </div>
                  )}

                  {issuedResult?.projectId === detail.id && (
                    <div className="border-brand-primary/30 bg-brand-surface mt-4 space-y-3 rounded-xl border p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-brand-ink text-xs font-semibold">
                          {distributionNotice ??
                            es.admin.magicLinks.resultSummaryEmail(
                              issuedResult.sentCount ?? 0,
                              issuedResult.previewCount ?? 0,
                              issuedResult.failedCount ?? 0,
                              issuedResult.skippedWhatsappOnlyCount ?? 0,
                            )}
                        </p>
                        {issuedResult.mode === 'preview' && issuedResult.channel !== 'whatsapp' && (
                          <span className="bg-brand-accent-soft text-brand-accent-text rounded-full px-2.5 py-0.5 text-[11px] font-medium">
                            {es.admin.magicLinks.previewBadge}
                          </span>
                        )}
                      </div>

                      {issuedResult.links && issuedResult.links.length > 0 && (
                        <div className="space-y-2">
                          {issuedResult.links.map((linkItem) => {
                            const isCopied = copiedEvaluatorId === linkItem.evaluatorId;
                            const directUrl = linkItem.magicLinkUrl ?? linkItem.previewUrl;
                            return (
                              <div
                                key={linkItem.evaluatorId}
                                className="border-brand-border bg-brand-bg/50 flex flex-col gap-2.5 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between"
                              >
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p className="text-brand-ink truncate text-xs font-semibold">
                                      {linkItem.evaluatorName}
                                    </p>
                                    {linkItem.emailStatus && (
                                      <span
                                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                          linkItem.emailStatus === 'sent'
                                            ? 'bg-brand-success-bg text-brand-success'
                                            : linkItem.emailStatus === 'preview'
                                              ? 'bg-brand-accent-soft text-brand-accent-text'
                                              : 'bg-brand-danger-bg text-brand-danger'
                                        }`}
                                      >
                                        {linkItem.emailStatus === 'sent'
                                          ? es.admin.magicLinks.statusSent
                                          : linkItem.emailStatus === 'preview'
                                            ? es.admin.magicLinks.statusPreview
                                            : es.admin.magicLinks.statusFailed}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-brand-muted truncate text-[11px]">
                                    {linkItem.evaluatorEmail} ·{' '}
                                    {es.admin.magicLinks.pendingCount(linkItem.pendingAssignments)}
                                  </p>
                                  {linkItem.errorReason && (
                                    <p className="text-brand-danger mt-1 text-[11px]">
                                      {linkItem.errorReason}
                                    </p>
                                  )}
                                </div>

                                <div className="flex shrink-0 flex-wrap items-center gap-2">
                                  {linkItem.whatsappUrl && (
                                    <a
                                      href={linkItem.whatsappUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="border-brand-success/40 bg-brand-success-bg text-brand-success hover:opacity-90 inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-opacity"
                                    >
                                      <MessageCircle className="size-3.5" />
                                      {es.admin.magicLinks.openWhatsappReady}
                                    </a>
                                  )}
                                  {directUrl && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          void handleCopyLink(linkItem.evaluatorId, directUrl);
                                        }}
                                        className="border-brand-border bg-brand-surface text-brand-ink hover:border-brand-primary inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors"
                                      >
                                        {isCopied ? (
                                          <Check className="text-brand-success size-3.5" />
                                        ) : (
                                          <Copy className="size-3.5" />
                                        )}
                                        {isCopied
                                          ? es.admin.magicLinks.copiedAction
                                          : es.admin.magicLinks.copyAction}
                                      </button>
                                      <a
                                        href={directUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors"
                                      >
                                        <ExternalLink className="size-3.5" />
                                        {es.admin.magicLinks.openAction}
                                      </a>
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Collapsible Assignments Section */}
              <div className="space-y-4">
                <button
                  type="button"
                  aria-expanded={assignmentsExpanded}
                  onClick={() => {
                    setAssignmentsExpanded((prev) => !prev);
                  }}
                  className="border-brand-border bg-brand-bg/50 hover:border-brand-primary/40 flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-left transition-colors"
                >
                  <span className="text-brand-ink text-sm font-semibold">
                    {es.admin.projects.assignmentsHeader(detail.metrics.totalAssignments)}
                  </span>
                  <span className="text-brand-muted inline-flex items-center gap-1 text-xs font-medium">
                    <span>
                      {assignmentsExpanded
                        ? es.admin.projects.assignmentsHide
                        : es.admin.projects.assignmentsShow}
                    </span>
                    {assignmentsExpanded ? (
                      <ChevronUp className="size-4" />
                    ) : (
                      <ChevronDown className="size-4" />
                    )}
                  </span>
                </button>

                {assignmentsExpanded && (
                  <>
                    {/* Single-row compact Assignment Filter Pills */}
                    <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2">
                      {(
                        [
                          {
                            id: 'ALL' as const,
                            label: `${es.admin.projects.filterAll} (${String(detail.metrics.totalAssignments)})`,
                          },
                          {
                            id: 'PENDING' as const,
                            label: `${es.admin.projects.filterPending} (${String(detail.metrics.pendingAssignments)})`,
                          },
                          {
                            id: 'COMPLETED' as const,
                            label: `${es.admin.projects.filterCompleted} (${String(detail.metrics.completedAssignments)})`,
                          },
                        ] as const
                      ).map((pill) => {
                        const active = assignmentFilter === pill.id;
                        return (
                          <button
                            key={pill.id}
                            type="button"
                            onClick={() => {
                              setAssignmentFilter(pill.id);
                            }}
                            className={`inline-flex min-h-10 items-center justify-center rounded-xl border px-1.5 text-[11px] font-medium whitespace-nowrap transition-colors sm:min-h-11 sm:px-3.5 sm:text-xs ${
                              active
                                ? 'border-brand-primary bg-brand-primary text-brand-primary-fg'
                                : 'border-brand-border bg-brand-bg text-brand-ink hover:border-brand-primary/50'
                            }`}
                          >
                            {pill.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Assignments List (Mobile cards + Desktop table) */}
                    {filteredAssignments.length === 0 ? (
                      <p className="bg-brand-background text-brand-muted rounded-xl px-4 py-6 text-center text-sm">
                        {es.admin.projects.noAssignmentsMatch}
                      </p>
                    ) : (
                      <>
                        {/* Mobile Cards */}
                        <div className="space-y-2.5 md:hidden">
                          {filteredAssignments.map((item) => (
                            <div
                              key={item.id}
                              className="border-brand-border bg-brand-bg/50 rounded-xl border p-3.5 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-brand-muted">{es.admin.projects.tableEvaluator}</p>
                                  <p className="text-brand-ink truncate font-semibold">
                                    {item.evaluator.name}
                                  </p>
                                  <p className="text-brand-muted truncate">
                                    {item.evaluator.whatsappOnly
                                      ? es.admin.magicLinks.whatsappOnlyBadge
                                      : item.evaluator.email}
                                  </p>
                                </div>
                                <span
                                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                                    item.status === 'COMPLETED'
                                      ? 'bg-brand-success-bg text-brand-success'
                                      : 'bg-brand-warning-bg text-brand-warning'
                                  }`}
                                >
                                  {item.status === 'COMPLETED' ? (
                                    <CheckCircle2 className="size-3.5" />
                                  ) : (
                                    <Clock className="size-3.5" />
                                  )}
                                  {item.status === 'COMPLETED'
                                    ? es.evaluations.statusCompleted
                                    : es.evaluations.statusPending}
                                </span>
                              </div>
                              <div className="border-brand-border mt-2.5 grid grid-cols-2 gap-2 border-t pt-2.5">
                                <div className="min-w-0">
                                  <p className="text-brand-muted">{es.admin.projects.tableEvaluatee}</p>
                                  <p className="text-brand-ink truncate font-medium">{item.evaluatee.name}</p>
                                </div>
                                <div>
                                  <p className="text-brand-muted">{es.admin.projects.tableRelationship}</p>
                                  <p className="text-brand-ink font-medium">
                                    {getRelationshipLabel(item.relationship)}
                                  </p>
                                </div>
                              </div>
                              {item.completedAt !== null && (
                                <p className="text-brand-muted mt-2 text-[11px]">
                                  {es.admin.projects.tableCompletedAt}: {formatDateTime(item.completedAt)}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>

                        {/* Desktop Table */}
                        <div className="hidden overflow-x-auto md:block">
                          <table className="w-full border-collapse text-left text-sm">
                            <thead>
                              <tr className="border-brand-border text-brand-muted border-b text-xs uppercase">
                                <th className="py-2.5 pr-4 font-semibold">
                                  {es.admin.projects.tableEvaluator}
                                </th>
                                <th className="py-2.5 pr-4 font-semibold">
                                  {es.admin.projects.tableEvaluatee}
                                </th>
                                <th className="py-2.5 pr-4 font-semibold">
                                  {es.admin.projects.tableRelationship}
                                </th>
                                <th className="py-2.5 pr-4 font-semibold">{es.admin.projects.tableStatus}</th>
                                <th className="py-2.5 font-semibold">{es.admin.projects.tableCompletedAt}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-brand-border divide-y text-xs">
                              {filteredAssignments.map((item) => (
                                <tr key={item.id} className="hover:bg-brand-bg/50">
                                  <td className="py-3 pr-4">
                                    <p className="text-brand-ink font-medium">{item.evaluator.name}</p>
                                    <p className="text-brand-muted">
                                      {item.evaluator.whatsappOnly
                                        ? es.admin.magicLinks.whatsappOnlyBadge
                                        : item.evaluator.email}
                                    </p>
                                  </td>
                                  <td className="py-3 pr-4">
                                    <p className="text-brand-ink font-medium">{item.evaluatee.name}</p>
                                    <p className="text-brand-muted">
                                      {item.evaluatee.whatsappOnly
                                        ? es.admin.magicLinks.whatsappOnlyBadge
                                        : item.evaluatee.email}
                                    </p>
                                  </td>
                                  <td className="text-brand-ink py-3 pr-4">
                                    {getRelationshipLabel(item.relationship)}
                                  </td>
                                  <td className="py-3 pr-4">
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium ${
                                        item.status === 'COMPLETED'
                                          ? 'bg-brand-success-bg text-brand-success'
                                          : 'bg-brand-warning-bg text-brand-warning'
                                      }`}
                                    >
                                      {item.status === 'COMPLETED' ? (
                                        <CheckCircle2 className="size-3.5" />
                                      ) : (
                                        <Clock className="size-3.5" />
                                      )}
                                      {item.status === 'COMPLETED'
                                        ? es.evaluations.statusCompleted
                                        : es.evaluations.statusPending}
                                    </span>
                                  </td>
                                  <td className="text-brand-muted py-3">
                                    {formatDateTime(item.completedAt)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
