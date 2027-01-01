import { z } from 'zod';

import { APP_ENVIRONMENTS } from '../shared/constants';
import type { AppEnvironment } from '../shared/types';

export { APP_ENVIRONMENTS };
export type { AppEnvironment };

/**
 * Raw Cloudflare Worker bindings. This is the ONLY place where the runtime
 * environment shape is declared; the rest of the app consumes `AppConfig`.
 */
export interface Bindings {
  DB?: D1Database;
  APP_ENV?: string;
  LOG_LEVEL?: string;
  DEMO_MODE?: string;
  EMAIL_MODE?: string;
  APP_BASE_URL?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  EMAIL_FROM?: string;
}

export const DEFAULT_RESEND_FROM_EMAIL = 'Evaluacion 360 <onboarding@resend.dev>' as const;

export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;
export const EMAIL_MODES = ['preview', 'resend'] as const;

/**
 * Fail-closed demo mode check: returns `true` ONLY when `env.DEMO_MODE === "true"`.
 * Missing, empty, `"false"`, `"1"`, or any other value evaluates to `false`.
 */
export function isDemoMode(env: Pick<Bindings, 'DEMO_MODE'> | undefined): boolean {
  return env?.DEMO_MODE === 'true';
}

/**
 * Fail-closed environment resolver: missing or unrecognized values behave as `"production"`.
 */
export function getAppEnv(env: Pick<Bindings, 'APP_ENV'> | undefined): AppEnvironment {
  const raw = env?.APP_ENV;
  if (
    raw === 'development' ||
    raw === 'test' ||
    raw === 'preview' ||
    raw === 'demo' ||
    raw === 'production'
  ) {
    return raw;
  }
  return 'production';
}

const d1BindingSchema = z.custom<D1Database>(
  (value) =>
    typeof value === 'object' &&
    value !== null &&
    'prepare' in value &&
    typeof Reflect.get(value, 'prepare') === 'function',
  { error: 'DB binding must be a D1Database' },
);

const optionalNonEmptyString = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().min(1).optional(),
);

const optionalBaseUrl = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z
    .url()
    .transform((url) => url.replace(/\/+$/, ''))
    .optional(),
);

const configSchema = z.object({
  // Fail-secure default: unknown environments fail closed at startup/request.
  APP_ENV: z.enum(APP_ENVIRONMENTS).default('production'),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  EMAIL_MODE: z.enum(EMAIL_MODES).default('preview'),
  APP_BASE_URL: optionalBaseUrl,
  RESEND_API_KEY: optionalNonEmptyString,
  RESEND_FROM_EMAIL: optionalNonEmptyString,
  EMAIL_FROM: optionalNonEmptyString,
  DB: d1BindingSchema.optional(),
});

export type EmailMode = (typeof EMAIL_MODES)[number];

export interface AppConfig {
  readonly appEnv: AppEnvironment;
  readonly logLevel: (typeof LOG_LEVELS)[number];
  readonly demoMode: boolean;
  readonly emailMode: EmailMode;
  readonly appBaseUrl: string | undefined;
  readonly resendApiKey: string | undefined;
  readonly emailFrom: string;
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
    EMAIL_MODE: source.EMAIL_MODE,
    APP_BASE_URL: source.APP_BASE_URL,
    RESEND_API_KEY: source.RESEND_API_KEY,
    RESEND_FROM_EMAIL: source.RESEND_FROM_EMAIL,
    EMAIL_FROM: source.EMAIL_FROM,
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
    demoMode: isDemoMode(source),
    emailMode: parsed.data.EMAIL_MODE,
    appBaseUrl: parsed.data.APP_BASE_URL,
    resendApiKey: parsed.data.RESEND_API_KEY,
    emailFrom: parsed.data.RESEND_FROM_EMAIL ?? parsed.data.EMAIL_FROM ?? DEFAULT_RESEND_FROM_EMAIL,
    db: parsed.data.DB,
    dbBound: parsed.data.DB !== undefined,
  });

  cache.set(source, config);
  return config;
}
