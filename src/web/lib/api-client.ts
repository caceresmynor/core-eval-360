import type { ErrorCode } from '../../shared/envelope';
import { extractFilenameFromContentDisposition, interpretImportResponse } from './admin-helpers';
import type {
  AdminProjectDetailDto,
  AdminProjectsResponse,
  AnonymityThresholdDto,
  AuthMeResponse,
  CloneAdminProjectPayload,
  CloneAdminProjectResponse,
  CloneProjectToTenantPayload,
  ConsultancyTenantsResponse,
  CreateAdminProjectPayload,
  CreateAdminProjectResponse,
  CreateBehaviorPayload,
  CreateCompetencyPayload,
  CreateConsultancyTenantPayload,
  CreateConsultancyTenantResponse,
  CreateQuestionPayload,
  DemoUsersResponse,
  DraftAnswerPayload,
  EvaluatorPortalDto,
  ImportUploadResult,
  IndividualAnalyticsReportDto,
  IssueProjectMagicLinksResponse,
  MagicLinkResponse,
  ProjectAnalyticsReportDto,
  ProjectQuestionnaireResponse,
  QuestionnaireBehaviorDto,
  QuestionnaireCompetencyDto,
  QuestionnaireQuestionDto,
  ResetDemoResponseDto,
  SaveDraftResponse,
  SeedSummaryDto,
  SubmitAssignmentResponse,
  SwitchConsultancyTenantResponse,
  TenantBrandingResponse,
  UpdateAdminProjectPayload,
  UpdateAdminProjectResponse,
  UpdateBehaviorPayload,
  UpdateCompetencyPayload,
  UpdateQuestionPayload,
  UpdateTenantBrandingPayload,
} from './api-types';

export type {
  AdminAssignmentItemDto,
  AdminProjectDetailDto,
  AdminProjectsResponse,
  AdminProjectSummaryDto,
  AnonymityThresholdDto,
  AuthMeResponse,
  AuthTenantDto,
  AuthUserDto,
  BehaviorRankingItemDto,
  CloneProjectToTenantPayload,
  CompetencyHighlightDto,
  CompetencyHistoricalBenchmarkDto,
  CompetencyRelationScoreDto,
  ConsensusLevelDto,
  ConsultancyTenantSummaryDto,
  ConsultancyTenantsResponse,
  CreateAdminProjectPayload,
  CreateAdminProjectResponse,
  CreateCompetencyPayload,
  CreateConsultancyTenantPayload,
  CreateConsultancyTenantResponse,
  CreateQuestionPayload,
  DemoUsersResponse,
  DevelopmentInsightCodeDto,
  DevelopmentInsightDto,
  DraftAnswerPayload,
  EntitySeedCountDto,
  EvaluationAnswerDto,
  EvaluationCompetencyDto,
  EvaluationQuestionDto,
  EvaluatorAssignmentDto,
  EvaluatorPortalDto,
  EvaluatorProjectDto,
  FavorabilityZoneDto,
  HeatmapCompetencyCellDto,
  HeatmapRowDto,
  HistoricalBenchmarkSummaryDto,
  ImportRowErrorCode,
  ImportRowErrorDto,
  ImportSummaryDto,
  ImportUploadResult,
  IndividualAnalyticsReportDto,
  IndividualCompetencyMetricDto,
  IssuedMagicLinkItemDto,
  IssueProjectMagicLinksResponse,
  JohariInsightDto,
  MagicLinkResponse,
  OrgCompetencySummaryDto,
  PerformanceBandDto,
  PerspectiveAlertDto,
  PerspectiveAlertTypeDto,
  ProjectAnalyticsReportDto,
  ProjectMetricsDto,
  ProjectQuestionnaireResponse,
  QualitativeFeedbackGroupDto,
  QuestionnaireCompetencyDto,
  QuestionnaireQuestionDto,
  RelationGroupSummaryDto,
  ResetDemoResponseDto,
  SaveDraftResponse,
  SeedSummaryDto,
  SubmitAssignmentResponse,
  SwitchConsultancyTenantResponse,
  TenantBrandingResponse,
  UpdateAdminProjectPayload,
  UpdateAdminProjectResponse,
  UpdateCompetencyPayload,
  UpdateQuestionPayload,
  UpdateTenantBrandingPayload,
} from './api-types';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: ErrorCode | 'NETWORK_ERROR';
  readonly details: unknown;

  constructor(status: number, code: ErrorCode | 'NETWORK_ERROR', message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface EnvelopeShape<T> {
  success?: boolean;
  data?: T;
  error?: {
    code?: ErrorCode;
    message?: string;
    details?: unknown;
  };
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers,
      credentials: 'include',
      cache: 'no-store',
    });
  } catch {
    throw new ApiClientError(0, 'NETWORK_ERROR', 'No fue posible conectar con el servidor.');
  }

  let body: EnvelopeShape<T> | null;
  try {
    body = (await response.json()) as EnvelopeShape<T>;
  } catch {
    body = null;
  }

  if (!response.ok || !body?.success || body.data === undefined) {
    const code = body?.error?.code ?? 'INTERNAL_ERROR';
    const message = body?.error?.message ?? 'Ocurrió un error al procesar la solicitud.';
    throw new ApiClientError(response.status, code, message, body?.error?.details);
  }

  return body.data;
}

async function requestBinary(
  path: string,
  fallbackFilename: string,
): Promise<{ readonly blob: Blob; readonly filename: string }> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });
  } catch {
    throw new ApiClientError(0, 'NETWORK_ERROR', 'No fue posible conectar con el servidor.');
  }

  if (!response.ok) {
    let body: EnvelopeShape<unknown> | null;
    try {
      body = (await response.json()) as EnvelopeShape<unknown>;
    } catch {
      body = null;
    }
    const code = body?.error?.code ?? 'INTERNAL_ERROR';
    const message = body?.error?.message ?? 'No fue posible descargar el archivo solicitado.';
    throw new ApiClientError(response.status, code, message, body?.error?.details);
  }

  const blob = await response.blob();
  const filename = extractFilenameFromContentDisposition(
    response.headers.get('Content-Disposition'),
    fallbackFilename,
  );
  return { blob, filename };
}

export function triggerBrowserDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1_000);
}

export const apiClient = {
  fetchMe: () => requestJson<AuthMeResponse>('/api/auth/me'),

  requestMagicLink: (email: string) =>
    requestJson<MagicLinkResponse>('/api/auth/magic-link', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  verifyMagicLink: (token: string) =>
    requestJson<AuthMeResponse>('/api/auth/verify', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),

  loginWithPassword: (email: string, password: string) =>
    requestJson<AuthMeResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  logout: () =>
    requestJson<{ loggedOut: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  fetchDemoUsers: () => requestJson<DemoUsersResponse>('/api/auth/demo-users'),

  runDemoSeed: () =>
    requestJson<SeedSummaryDto>('/api/dev/seed', {
      method: 'POST',
    }),

  resetDemoData: () =>
    requestJson<ResetDemoResponseDto>('/api/dev/reset', {
      method: 'POST',
    }),

  fetchMyEvaluations: () => requestJson<EvaluatorPortalDto>('/api/me/evaluations'),

  saveDraftAnswers: (assignmentId: string, answers: readonly DraftAnswerPayload[]) =>
    requestJson<SaveDraftResponse>(`/api/assignments/${encodeURIComponent(assignmentId)}/answers`, {
      method: 'PUT',
      body: JSON.stringify({ answers }),
    }),

  submitAssignment: (assignmentId: string) =>
    requestJson<SubmitAssignmentResponse>(`/api/assignments/${encodeURIComponent(assignmentId)}/submit`, {
      method: 'POST',
    }),

  fetchAdminProjects: () => requestJson<AdminProjectsResponse>('/api/admin/projects'),

  fetchAdminProjectDetail: (projectId: string) =>
    requestJson<AdminProjectDetailDto>(`/api/admin/projects/${encodeURIComponent(projectId)}`),

  issueProjectMagicLinks: (
    projectId: string,
    options?: {
      readonly evaluatorId?: string;
      readonly evaluatorIds?: readonly string[];
      readonly channel?: 'email' | 'whatsapp' | 'both';
      readonly isReminder?: boolean;
    },
  ) => {
    const payload: {
      evaluatorId?: string;
      evaluatorIds?: readonly string[];
      channel?: 'email' | 'whatsapp' | 'both';
      isReminder?: boolean;
    } = {};
    if (options?.evaluatorId) payload.evaluatorId = options.evaluatorId;
    if (options?.evaluatorIds && options.evaluatorIds.length > 0) {
      payload.evaluatorIds = options.evaluatorIds;
    }
    if (options?.channel) payload.channel = options.channel;
    if (options?.isReminder !== undefined) payload.isReminder = options.isReminder;
    const hasBody = Object.keys(payload).length > 0;

    return requestJson<IssueProjectMagicLinksResponse>(
      `/api/admin/projects/${encodeURIComponent(projectId)}/magic-links`,
      {
        method: 'POST',
        ...(hasBody ? { body: JSON.stringify(payload) } : {}),
      },
    );
  },

  downloadProjectExportXlsx: (projectId: string, fallbackFilename = 'evaluacion-360-export.xlsx') =>
    requestBinary(
      `/api/admin/projects/${encodeURIComponent(projectId)}/export?format=xlsx`,
      fallbackFilename,
    ),

  fetchProjectReport: (
    projectId: string,
    anonymityThreshold: AnonymityThresholdDto = 3,
    department?: string,
  ) => {
    const params = new URLSearchParams({ anonymityThreshold: String(anonymityThreshold) });
    if (department && department.trim().length > 0) {
      params.set('department', department.trim());
    }
    return requestJson<ProjectAnalyticsReportDto>(
      `/api/admin/projects/${encodeURIComponent(projectId)}/reports?${params.toString()}`,
    );
  },

  fetchIndividualReport: (
    projectId: string,
    evaluateeId: string,
    anonymityThreshold: AnonymityThresholdDto = 3,
  ) =>
    requestJson<IndividualAnalyticsReportDto>(
      `/api/admin/projects/${encodeURIComponent(projectId)}/reports/evaluatees/${encodeURIComponent(evaluateeId)}?anonymityThreshold=${String(anonymityThreshold)}`,
    ),

  downloadImportTemplate: () => requestBinary('/api/import/template', 'core-eval-360-template.xlsx'),

  uploadImportExcel: async (file: File): Promise<ImportUploadResult> => {
    const formData = new FormData();
    formData.append('file', file);

    let response: Response;
    try {
      response = await fetch('/api/import', {
        method: 'POST',
        body: formData,
        credentials: 'include',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
        },
      });
    } catch {
      throw new ApiClientError(0, 'NETWORK_ERROR', 'No fue posible conectar con el servidor.');
    }

    let rawBody: unknown;
    try {
      rawBody = await response.json();
    } catch {
      rawBody = null;
    }

    const interpreted = interpretImportResponse(response.status, rawBody);
    if (interpreted.kind === 'error') {
      throw new ApiClientError(interpreted.status, interpreted.code as ErrorCode, interpreted.message);
    }

    return {
      status: interpreted.status,
      summary: interpreted.summary,
    };
  },

  createAdminProject: (payload: CreateAdminProjectPayload) =>
    requestJson<CreateAdminProjectResponse>('/api/admin/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAdminProject: (projectId: string, payload: UpdateAdminProjectPayload) =>
    requestJson<UpdateAdminProjectResponse>(`/api/admin/projects/${encodeURIComponent(projectId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  cloneAdminProject: (projectId: string, payload: CloneAdminProjectPayload) =>
    requestJson<CloneAdminProjectResponse>(`/api/admin/projects/${encodeURIComponent(projectId)}/clone`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  fetchProjectQuestionnaire: (projectId: string) =>
    requestJson<ProjectQuestionnaireResponse>(
      `/api/admin/projects/${encodeURIComponent(projectId)}/questionnaire`,
    ),

  createCompetency: (projectId: string, payload: CreateCompetencyPayload) =>
    requestJson<{ readonly competency: QuestionnaireCompetencyDto }>(
      `/api/admin/projects/${encodeURIComponent(projectId)}/competencies`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  updateCompetency: (projectId: string, competencyId: string, payload: UpdateCompetencyPayload) =>
    requestJson<{ readonly competency: QuestionnaireCompetencyDto }>(
      `/api/admin/projects/${encodeURIComponent(projectId)}/competencies/${encodeURIComponent(competencyId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),

  deleteCompetency: (projectId: string, competencyId: string) =>
    requestJson<{
      readonly deleted: true;
      readonly competencyId: string;
      readonly removedQuestions: number;
    }>(
      `/api/admin/projects/${encodeURIComponent(projectId)}/competencies/${encodeURIComponent(competencyId)}`,
      {
        method: 'DELETE',
      },
    ),

  createBehavior: (projectId: string, competencyId: string, payload: CreateBehaviorPayload) =>
    requestJson<{ readonly behavior: QuestionnaireBehaviorDto }>(
      `/api/admin/projects/${encodeURIComponent(projectId)}/competencies/${encodeURIComponent(competencyId)}/behaviors`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  updateBehavior: (projectId: string, behaviorId: string, payload: UpdateBehaviorPayload) =>
    requestJson<{ readonly behavior: QuestionnaireBehaviorDto }>(
      `/api/admin/projects/${encodeURIComponent(projectId)}/behaviors/${encodeURIComponent(behaviorId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),

  deleteBehavior: (projectId: string, behaviorId: string) =>
    requestJson<{
      readonly deleted: true;
      readonly behaviorId: string;
      readonly unlinkedQuestions: number;
    }>(`/api/admin/projects/${encodeURIComponent(projectId)}/behaviors/${encodeURIComponent(behaviorId)}`, {
      method: 'DELETE',
    }),

  createQuestion: (projectId: string, competencyId: string, payload: CreateQuestionPayload) =>
    requestJson<{ readonly question: QuestionnaireQuestionDto }>(
      `/api/admin/projects/${encodeURIComponent(projectId)}/competencies/${encodeURIComponent(competencyId)}/questions`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  updateQuestion: (projectId: string, questionId: string, payload: UpdateQuestionPayload) =>
    requestJson<{ readonly question: QuestionnaireQuestionDto }>(
      `/api/admin/projects/${encodeURIComponent(projectId)}/questions/${encodeURIComponent(questionId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),

  deleteQuestion: (projectId: string, questionId: string) =>
    requestJson<{ readonly deleted: true; readonly questionId: string }>(
      `/api/admin/projects/${encodeURIComponent(projectId)}/questions/${encodeURIComponent(questionId)}`,
      {
        method: 'DELETE',
      },
    ),

  fetchTenantBranding: () => requestJson<TenantBrandingResponse>('/api/admin/branding'),

  updateTenantBranding: (payload: UpdateTenantBrandingPayload) =>
    requestJson<TenantBrandingResponse>('/api/admin/branding', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  fetchConsultancyTenants: () => requestJson<ConsultancyTenantsResponse>('/api/consultancy/tenants'),

  createConsultancyTenant: (payload: CreateConsultancyTenantPayload) =>
    requestJson<CreateConsultancyTenantResponse>('/api/consultancy/tenants', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  switchConsultancyTenant: (tenantId: string) =>
    requestJson<SwitchConsultancyTenantResponse>('/api/consultancy/switch-tenant', {
      method: 'POST',
      body: JSON.stringify({ tenantId }),
    }),

  cloneProjectToTenant: (projectId: string, payload: CloneProjectToTenantPayload) =>
    requestJson<CloneAdminProjectResponse>(
      `/api/consultancy/projects/${encodeURIComponent(projectId)}/clone-to-tenant`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
};
