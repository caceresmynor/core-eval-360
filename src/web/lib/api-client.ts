import type { ErrorCode } from '../../shared/envelope';
import type {
  AuthMeResponse,
  DemoUsersResponse,
  DraftAnswerPayload,
  EvaluatorPortalDto,
  MagicLinkResponse,
  SaveDraftResponse,
  SubmitAssignmentResponse,
} from './api-types';

export type {
  AuthMeResponse,
  AuthTenantDto,
  AuthUserDto,
  DemoUsersResponse,
  DraftAnswerPayload,
  EvaluationAnswerDto,
  EvaluationCompetencyDto,
  EvaluationQuestionDto,
  EvaluatorAssignmentDto,
  EvaluatorPortalDto,
  EvaluatorProjectDto,
  MagicLinkResponse,
  SaveDraftResponse,
  SubmitAssignmentResponse,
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
    requestJson<{ tenantSlug: string }>('/api/dev/seed', {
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
};
