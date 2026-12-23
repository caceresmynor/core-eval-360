import type { ILogger, LogContext, LogLevel } from '../../domain/ports/logger';
import type { JsonValue } from '../../shared/types';

const LEVEL_WEIGHT = new Map<LogLevel, number>([
  ['debug', 10],
  ['info', 20],
  ['warn', 30],
  ['error', 40],
]);

export const REDACTED = '[REDACTED]';
const REDACTED_EMAIL = '[REDACTED_EMAIL]';
const MAX_DEPTH = 6;
const MAX_STRING_LENGTH = 2_000;

/**
 * Keys whose values are always redacted (case-insensitive, substring match).
 * Covers credentials, session material and PII (docs/SECURITY.md §8).
 */
const SENSITIVE_KEY_PATTERN =
  /pass(word|wd)?|secret|token|cookie|authorization|auth[-_]?header|api[-_]?key|session|credential|private[-_]?key|e-?mail|phone|answer|response[-_]?text|magic[-_]?link|ssn|dni/i;

// Simple, linear-time email matcher (no nested quantifiers → ReDoS-safe).
const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Bearer / magic-link style tokens embedded in free text.
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;

export type LogSink = (line: string, level: LogLevel) => void;

const defaultSink: LogSink = (line, level) => {
  // Workers Logs and Node.js both ingest JSON lines from the console.
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
};

function redactString(value: string): string {
  const truncated =
    value.length > MAX_STRING_LENGTH ? `${value.slice(0, MAX_STRING_LENGTH)}…[truncated]` : value;
  return truncated.replace(EMAIL_PATTERN, REDACTED_EMAIL).replace(BEARER_PATTERN, `Bearer ${REDACTED}`);
}

function serializeError(error: Error, depth: number): JsonValue {
  const out: Record<string, JsonValue> = {
    name: error.name,
    message: redactString(error.message),
  };
  if (error.stack) out['stack'] = redactString(error.stack);
  if (error.cause !== undefined && depth < MAX_DEPTH) {
    out['cause'] = sanitize(error.cause, depth + 1);
  }
  return out;
}

/** Deep-copies `value` into JSON, redacting sensitive keys and PII patterns. */
export function sanitize(value: unknown, depth = 0): JsonValue {
  if (value === null || value === undefined) return null;
  if (depth > MAX_DEPTH) return '[MaxDepth]';

  switch (typeof value) {
    case 'string':
      return redactString(value);
    case 'number':
      return Number.isFinite(value) ? value : String(value);
    case 'boolean':
      return value;
    case 'bigint':
      return value.toString();
    case 'object':
      break;
    case 'undefined':
      return null;
    case 'function':
    case 'symbol':
      return `[${typeof value}]`;
  }

  if (value instanceof Error) return serializeError(value, depth);
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map((item) => sanitize(item, depth + 1));

  const entries: [string, JsonValue][] = [];
  for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
    if (inner === undefined) continue;
    entries.push([key, SENSITIVE_KEY_PATTERN.test(key) ? REDACTED : sanitize(inner, depth + 1)]);
  }
  return Object.fromEntries(entries);
}

export interface ConsoleLoggerOptions {
  level?: LogLevel;
  bindings?: LogContext;
  sink?: LogSink;
  now?: () => number;
}

/**
 * Structured JSON implementation of `ILogger` with mandatory redaction.
 * Portable: works on Cloudflare Workers (Workers Logs) and Node.js 22 (stdout → CloudWatch).
 */
export class ConsoleLogger implements ILogger {
  private readonly level: LogLevel;
  private readonly bindings: LogContext;
  private readonly sink: LogSink;
  private readonly now: () => number;

  constructor(options: ConsoleLoggerOptions = {}) {
    this.level = options.level ?? 'info';
    this.bindings = options.bindings ?? {};
    this.sink = options.sink ?? defaultSink;
    this.now = options.now ?? Date.now;
  }

  debug(message: string, context?: LogContext): void {
    this.write('debug', message, context);
  }

  info(message: string, context?: LogContext): void {
    this.write('info', message, context);
  }

  warn(message: string, context?: LogContext): void {
    this.write('warn', message, context);
  }

  error(message: string, context?: LogContext): void {
    this.write('error', message, context);
  }

  child(bindings: LogContext): ILogger {
    return new ConsoleLogger({
      level: this.level,
      bindings: { ...this.bindings, ...bindings },
      sink: this.sink,
      now: this.now,
    });
  }

  private write(level: LogLevel, message: string, context?: LogContext): void {
    if ((LEVEL_WEIGHT.get(level) ?? 0) < (LEVEL_WEIGHT.get(this.level) ?? 0)) return;

    const payload = sanitize({ ...this.bindings, ...context });
    const entry = {
      level,
      msg: redactString(message),
      timestamp: new Date(this.now()).toISOString(),
      ...(typeof payload === 'object' && payload !== null && !Array.isArray(payload) ? payload : {}),
    };

    try {
      this.sink(JSON.stringify(entry), level);
    } catch {
      // Logging must never break request handling.
    }
  }
}
