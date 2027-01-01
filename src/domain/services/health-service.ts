import { APP_VERSION, SERVICE_NAME } from '../../shared/constants';
import type { AppEnvironment, HealthResponse } from '../../shared/types';
import type { IClock } from '../ports/clock';

export interface HealthInput {
  appEnv: AppEnvironment;
  demoMode: boolean;
  dbBound: boolean;
  dbConnected: boolean;
  schemaReady: boolean;
  requestId: string;
}

/**
 * Builds the service health report. Pure domain logic: infrastructure facts
 * (DB binding, connectivity and migration status) are provided by the caller.
 */
export function buildHealthReport(input: HealthInput, clock: IClock): HealthResponse {
  return {
    status: 'ok',
    service: SERVICE_NAME,
    version: APP_VERSION,
    appEnv: input.appEnv,
    demoMode: input.demoMode,
    dbBound: input.dbBound,
    dbConnected: input.dbConnected,
    schemaReady: input.schemaReady,
    requestId: input.requestId,
    timestamp: new Date(clock.now()).toISOString(),
  };
}
