import { createApp, type AppDependencies } from '../src/api/app';
import type { Bindings } from '../src/infra/config';

export const FIXED_NOW = Date.UTC(2026, 0, 15, 12, 0, 0);

export interface CapturedLog {
  level: string;
  line: string;
  entry: Record<string, unknown>;
}

/** Builds the real composition root with a fixed clock and an in-memory log sink. */
export function createTestApp(overrides: AppDependencies = {}) {
  const logs: CapturedLog[] = [];
  const app = createApp({
    clock: { now: () => FIXED_NOW },
    logSink: (line, level) => {
      logs.push({ level, line, entry: JSON.parse(line) as Record<string, unknown> });
    },
    ...overrides,
  });
  return { app, logs };
}

export function testEnv(extra: Partial<Bindings> = {}): Bindings {
  return { APP_ENV: 'test', LOG_LEVEL: 'debug', ...extra };
}

/** Minimal D1 stand-in: only enough shape to pass binding validation. */
export function fakeD1(): D1Database {
  return { prepare: () => ({}) } as unknown as D1Database;
}
