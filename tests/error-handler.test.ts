import { describe, expect, it } from 'vitest';

import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../src/domain/errors';
import { LIMITS } from '../src/shared/constants';
import type { ErrorEnvelope } from '../src/shared/envelope';
import { createTestApp, testEnv } from './helpers';

const INTERNAL_DETAIL = 'connection refused to db-primary.internal:5432 user=svc_admin';

describe('global error handler', () => {
  it('returns a generic 500 envelope without leaking stack traces or internals', async () => {
    const { app, logs } = createTestApp();
    app.get('/api/__test__/boom', () => {
      throw new Error(INTERNAL_DETAIL);
    });

    const res = await app.request('/api/__test__/boom', {}, testEnv());
    const raw = await res.text();
    const body = JSON.parse(raw) as ErrorEnvelope;

    expect(res.status).toBe(500);
    expect(body).toEqual({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: expect.any(String) as string },
      requestId: res.headers.get('x-request-id'),
    });
    expect(raw).not.toContain(INTERNAL_DETAIL);
    expect(raw).not.toMatch(/stack|\bat .+:\d+:\d+/i);
    expect(raw).not.toContain('Error:');

    // Security headers are still applied to error responses.
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('content-security-policy')).toBeTruthy();

    // The failure is logged server-side for operators, correlated by requestId.
    const errorLog = logs.find((l) => l.entry['msg'] === 'request.unhandled_error');
    expect(errorLog?.level).toBe('error');
    expect(errorLog?.entry['requestId']).toBe(body.requestId);
  });

  it.each([
    [new ValidationError('Campo inválido.', { field: 'name' }), 400, 'VALIDATION_ERROR'],
    [new UnauthorizedError(), 401, 'UNAUTHORIZED'],
    [new ForbiddenError(), 403, 'FORBIDDEN'],
    [new NotFoundError(), 404, 'NOT_FOUND'],
    [new ConflictError(), 409, 'CONFLICT'],
  ] as const)('maps %s to HTTP %i', async (error, status, code) => {
    const { app } = createTestApp();
    app.get('/api/__test__/app-error', () => {
      throw error;
    });

    const res = await app.request('/api/__test__/app-error', {}, testEnv());
    const body = await res.json<ErrorEnvelope>();

    expect(res.status).toBe(status);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe(code);
    expect(body.error.message).toBe(error.message);
    expect(JSON.stringify(body)).not.toMatch(/stack/i);
  });

  it('includes safe details for validation errors', async () => {
    const { app } = createTestApp();
    app.get('/api/__test__/validation', () => {
      throw new ValidationError('Campo inválido.', { field: 'name' });
    });
    const res = await app.request('/api/__test__/validation', {}, testEnv());
    const body = await res.json<ErrorEnvelope>();
    expect(body.error.details).toEqual({ field: 'name' });
  });

  it('returns a JSON 404 envelope for unknown API routes', async () => {
    const { app } = createTestApp();
    const res = await app.request('/api/does-not-exist', {}, testEnv());
    const body = await res.json<ErrorEnvelope>();

    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toMatch(/application\/json/);
    expect(body.error.code).toBe('NOT_FOUND');
    expect(body.requestId).toBe(res.headers.get('x-request-id'));
  });

  it('rejects JSON bodies above the default payload limit with 413', async () => {
    const { app } = createTestApp();
    app.post('/api/__test__/echo', async (c) => c.json(await c.req.json()));

    const oversized = JSON.stringify({ data: 'x'.repeat(LIMITS.jsonBodyBytes + 1) });
    const res = await app.request(
      '/api/__test__/echo',
      { method: 'POST', body: oversized, headers: { 'Content-Type': 'application/json' } },
      testEnv(),
    );
    const body = await res.json<ErrorEnvelope>();

    expect(res.status).toBe(413);
    expect(body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('maps malformed JSON to a 400 envelope', async () => {
    const { app } = createTestApp();
    app.post('/api/__test__/echo', async (c) => c.json(await c.req.json()));

    const res = await app.request(
      '/api/__test__/echo',
      { method: 'POST', body: '{"broken": ', headers: { 'Content-Type': 'application/json' } },
      testEnv(),
    );
    const raw = await res.text();

    expect(res.status).toBe(400);
    expect((JSON.parse(raw) as ErrorEnvelope).error.code).toBe('VALIDATION_ERROR');
    expect(raw).not.toMatch(/SyntaxError|stack/);
  });

  it('fails closed with a generic 500 when bindings are invalid', async () => {
    const { app } = createTestApp();
    const res = await app.request('/api/health', {}, { APP_ENV: 'not-a-real-env' });
    const raw = await res.text();

    expect(res.status).toBe(500);
    expect((JSON.parse(raw) as ErrorEnvelope).error.code).toBe('INTERNAL_ERROR');
    expect(raw).not.toContain('APP_ENV');
  });
});
