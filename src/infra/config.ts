import { z } from 'zod';

/**
 * Raw Cloudflare Worker bindings. This is the ONLY place where the runtime
 * environment shape is declared; the rest of the app consumes `AppConfig`.
 *
 * `DB` stays optional until DB-01 enables the D1 binding in `wrangler.jsonc`.
 */
export interface Bindings {
  DB?: D1Database;
  APP_ENV?: string;
  LOG_LEVEL?: string;
  DEMO_MODE?: string;
}

export const APP_ENVIRONMENTS = ['development', 'test', 'preview', 'production'] as const;
export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;

const d1BindingSchema = z.custom<D1Database>(
  (value) =>
    typeof value === 'object' &&
    value !== null &&
    'prepare' in value &&
    typeof Reflect.get(value, 'prepare') === 'function',
  { error: 'DB binding must be a D1Database' },
);

const configSchema = z.object({
  // Fail-secure default: unknown environments behave as production.
  APP_ENV: z.enum(APP_ENVIRONMENTS).default('production'),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  // Fail-secure default: demo endpoints are disabled unless explicitly set to 'true'.
  DEMO_MODE: z.enum(['true', 'false']).default('false'),
  DB: d1BindingSchema.optional(),
});

export type AppEnvironment = (typeof APP_ENVIRONMENTS)[number];

export interface AppConfig {
  readonly appEnv: AppEnvironment;
  readonly logLevel: (typeof LOG_LEVELS)[number];
  readonly demoMode: boolean;
  readonly db: D1Database | undefined;
  readonly dbBound: boolean;
}

/** Raised at startup/first request when bindings are invalid. Never sent to clients. */
export class ConfigError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    // Only field paths and rule messages are included, never the offending values.
    super(`Invalid environment configuration: ${issues.join('; ')}`);
    this.name = 'ConfigError';
    this.issues = issues;
  }
}

const cache = new WeakMap<object, AppConfig>();

/**
 * Validates and normalises Worker bindings with Zod. Results are memoised per
 * bindings object (Workers reuse the same `env` across requests in an isolate).
 */
export function loadConfig(env: Bindings | undefined): AppConfig {
  const source: Bindings = env ?? {};
  const cached = cache.get(source);
  if (cached) return cached;

  const parsed = configSchema.safeParse({
    APP_ENV: source.APP_ENV,
    LOG_LEVEL: source.LOG_LEVEL,
    DEMO_MODE: source.DEMO_MODE,
    DB: source.DB,
  });

  if (!parsed.success) {
    throw new ConfigError(
      parsed.error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`),
    );
  }

  const config: AppConfig = Object.freeze({
    appEnv: parsed.data.APP_ENV,
    logLevel: parsed.data.LOG_LEVEL,
    demoMode: parsed.data.DEMO_MODE === 'true',
    db: parsed.data.DB,
    dbBound: parsed.data.DB !== undefined,
  });

  cache.set(source, config);
  return config;
}
