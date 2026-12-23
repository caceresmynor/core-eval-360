import type { JsonValue } from '../../shared/types';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

/**
 * Structured log context. Values must be JSON-serialisable.
 * Implementations MUST redact secrets and PII (see docs/SECURITY.md §8),
 * but callers must still avoid passing them in the first place.
 */
export type LogContext = Record<string, JsonValue | Error | undefined>;

/** Structured logger port. Adapters live in `src/infra/logging/`. */
export interface ILogger {
  debug(message: string, context?: LogContext): void;
  info(message: string, context?: LogContext): void;
  warn(message: string, context?: LogContext): void;
  error(message: string, context?: LogContext): void;
  /** Returns a logger that always includes `bindings` (e.g. `requestId`). */
  child(bindings: LogContext): ILogger;
}
