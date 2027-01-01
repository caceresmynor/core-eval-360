import { APP_ENVIRONMENTS, SERVICE_NAME } from '../../shared/constants';
import type { HealthResponse } from '../../shared/types';

const HEALTH_TIMEOUT_MS = 8_000;

/** Runtime guard: never trust the shape of network responses. */
export function isHealthResponse(value: unknown): value is HealthResponse {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  const appEnv = v['appEnv'];
  const validEnv = typeof appEnv === 'string' && APP_ENVIRONMENTS.some((env) => env === appEnv);
  return (
    v['status'] === 'ok' &&
    v['service'] === SERVICE_NAME &&
    typeof v['version'] === 'string' &&
    validEnv &&
    typeof v['demoMode'] === 'boolean' &&
    typeof v['dbBound'] === 'boolean' &&
    typeof v['dbConnected'] === 'boolean' &&
    typeof v['schemaReady'] === 'boolean' &&
    typeof v['requestId'] === 'string' &&
    typeof v['timestamp'] === 'string'
  );
}

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const timeout = AbortSignal.timeout(HEALTH_TIMEOUT_MS);
  const response = await fetch('/api/health', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'same-origin',
    cache: 'no-store',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });

  if (!response.ok) {
    throw new Error(`Health check failed with status ${String(response.status)}`);
  }

  const body: unknown = await response.json();
  if (!isHealthResponse(body)) {
    throw new Error('Unexpected health response shape');
  }
  return body;
}
