import { APP_VERSION, SERVICE_NAME } from '../../shared/constants';
import type { HealthResponse } from '../../shared/types';
import type { IClock } from '../ports/clock';

export interface HealthInput {
  dbBound: boolean;
  requestId: string;
}

/**
 * Builds the service health report. Pure domain logic: infrastructure facts
 * (e.g. whether a DB binding exists) are provided by the caller.
 */
export function buildHealthReport(input: HealthInput, clock: IClock): HealthResponse {
  return {
    status: 'ok',
    service: SERVICE_NAME,
    version: APP_VERSION,
    dbBound: input.dbBound,
    requestId: input.requestId,
    timestamp: new Date(clock.now()).toISOString(),
  };
}
