import { describe, expect, it } from 'vitest';

import { APP_VERSION, SERVICE_NAME } from '../src/shared/constants';
import type { HealthResponse } from '../src/shared/types';
import { createTestApp, fakeD1, FIXED_NOW, testEnv } from './helpers';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('GET /api/health', () => {
  it('returns 200 with the documented JSON contract', async () => {
    const { app } = createTestApp();
    const res = await app.request('/api/health', {}, testEnv());

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/application\/json/);

    const body = await res.json<HealthResponse>();
    expect(Object.keys(body).sort()).toEqual(
      ['dbBound', 'requestId', 'service', 'status', 'timestamp', 'version'].sort(),
    );
    expect(body).toMatchObject({
      status: 'ok',
      service: SERVICE_NAME,
      version: APP_VERSION,
      dbBound: false,
      timestamp: new Date(FIXED_NOW).toISOString(),
    });
    expect(body.version).toBe('2.0.0-alpha');
  });

  it('exposes a generated X-Request-Id matching the body requestId', async () => {
    const { app } = createTestApp();
    const res = await app.request('/api/health', {}, testEnv());
    const body = await res.json<HealthResponse>();

    const header = res.headers.get('x-request-id');
    expect(header).toMatch(UUID_PATTERN);
    expect(body.requestId).toBe(header);
  });

  it('reuses a safe inbound X-Request-Id and rejects unsafe ones', async () => {
    const { app } = createTestApp();

    const safe = await app.request(
      '/api/health',
      { headers: { 'X-Request-Id': 'edge-trace-12345678' } },
      testEnv(),
    );
    expect(safe.headers.get('x-request-id')).toBe('edge-trace-12345678');

    const unsafe = await app.request(
      '/api/health',
      { headers: { 'X-Request-Id': 'bad id\twith "injection"' } },
      testEnv(),
    );
    expect(unsafe.headers.get('x-request-id')).toMatch(UUID_PATTERN);
  });

  it('reports dbBound=true when a D1 binding is present', async () => {
    const { app } = createTestApp();
    const res = await app.request('/api/health', {}, testEnv({ DB: fakeD1() }));
    const body = await res.json<HealthResponse>();
    expect(body.dbBound).toBe(true);
  });

  it('sets the mandatory security headers', async () => {
    const { app } = createTestApp();
    const res = await app.request('/api/health', {}, testEnv());

    const csp = res.headers.get('content-security-policy') ?? '';
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain('unsafe-inline');
    expect(csp).not.toContain('unsafe-eval');

    expect(res.headers.get('strict-transport-security')).toBe('max-age=63072000; includeSubDomains; preload');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(res.headers.get('cross-origin-opener-policy')).toBe('same-origin');
    expect(res.headers.get('cross-origin-resource-policy')).toBe('same-origin');
    expect(res.headers.get('permissions-policy')).toContain('camera=()');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-powered-by')).toBeNull();
  });

  it('logs a structured access entry without query strings', async () => {
    const { app, logs } = createTestApp();
    await app.request('/api/health?token=super-secret-value', {}, testEnv());

    const access = logs.find((l) => l.entry['msg'] === 'request.completed');
    expect(access?.entry).toMatchObject({ level: 'info', method: 'GET', path: '/api/health', status: 200 });
    expect(typeof access?.entry['requestId']).toBe('string');
    expect(logs.map((l) => l.line).join('\n')).not.toContain('super-secret-value');
  });
});
