import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_RESEND_FROM_EMAIL } from '../src/infra/config';
import { ResendMailer } from '../src/infra/mail/resend-mailer';
import type { SuccessEnvelope } from '../src/shared/envelope';
import { createTestApp, testEnv } from './helpers';
import { createTestSqliteDb, type TestSqliteDb } from './sqlite-d1';

describe('Resend magic-link delivery regression (workerd Illegal invocation + ASCII sender + audit status)', () => {
  let db: TestSqliteDb;

  beforeEach(() => {
    db = createTestSqliteDb({ migrate: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    db.close();
  });

  it('calls POST https://api.resend.com/emails with unbound fetch even when DEMO_MODE=true', async () => {
    const { app } = createTestApp();
    const env = testEnv({
      DEMO_MODE: 'true',
      EMAIL_MODE: 'resend',
      RESEND_API_KEY: 're_test_123',
      DB: db.d1,
    });

    await app.request('/api/dev/seed', { method: 'POST' }, env);

    let calledWithMailerThis = false;
    let capturedUrl = '';
    let capturedAuth = '';
    let capturedPayload: Record<string, unknown> = {};

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(function mockFetch(
      this: unknown,
      input,
      init,
    ) {
      calledWithMailerThis = this instanceof ResendMailer;
      capturedUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const headers = new Headers(init?.headers);
      capturedAuth = headers.get('Authorization') ?? '';
      const bodyText = typeof init?.body === 'string' ? init.body : '{}';
      capturedPayload = JSON.parse(bodyText) as Record<string, unknown>;
      return Promise.resolve(new Response(JSON.stringify({ id: 'msg_test_001' }), { status: 200 }));
    });

    const res = await app.request(
      '/api/auth/magic-link',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@demo.example' }),
      },
      env,
    );

    expect(res.status).toBe(200);
    const body = await res.json<SuccessEnvelope<{ message: string; previewUrl?: string }>>();
    expect(body.data.previewUrl).toBeUndefined();

    // Must actually dispatch to Resend API
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(capturedUrl).toBe('https://api.resend.com/emails');
    expect(capturedAuth).toBe('Bearer re_test_123');
    // Must NEVER bind `this` to a ResendMailer instance (workerd throws Illegal invocation)
    expect(calledWithMailerThis).toBe(false);

    // ASCII-safe default sender
    expect(DEFAULT_RESEND_FROM_EMAIL).toBe('Evaluacion 360 <onboarding@resend.dev>');
    expect(capturedPayload['from']).toBe('Evaluacion 360 <onboarding@resend.dev>');
    expect(capturedPayload['to']).toEqual(['admin@demo.example']);
    expect(typeof capturedPayload['html']).toBe('string');
    expect(typeof capturedPayload['text']).toBe('string');
    expect(String(capturedPayload['html'])).toContain('/auth/verify?token=');
    expect(String(capturedPayload['text'])).toContain('/auth/verify?token=');

    // Audit log records deliveryStatus=sent without PII or API keys
    const auditRow = db.sqlite
      .prepare(
        "SELECT metadata_json FROM audit_logs WHERE action = 'AUTH_MAGIC_LINK_REQUESTED' ORDER BY created_at DESC LIMIT 1",
      )
      .get() as { metadata_json: string };
    const metadata = JSON.parse(auditRow.metadata_json) as Record<string, unknown>;
    expect(metadata).toEqual({ mode: 'resend', deliveryStatus: 'sent' });
    expect(auditRow.metadata_json).not.toContain('admin@demo.example');
    expect(auditRow.metadata_json).not.toContain('re_test_123');
  });

  it('records deliveryStatus=failed, httpStatus, and errorCode on Resend 403 while returning 200 anti-enumeration', async () => {
    const { app } = createTestApp();
    const env = testEnv({
      DEMO_MODE: 'true',
      EMAIL_MODE: 'resend',
      RESEND_API_KEY: 're_test_123',
      DB: db.d1,
    });

    await app.request('/api/dev/seed', { method: 'POST' }, env);

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({ message: 'You can only send testing emails to your own email address.' }),
        {
          status: 403,
        },
      ),
    );

    const res = await app.request(
      '/api/auth/magic-link',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@demo.example' }),
      },
      env,
    );

    expect(res.status).toBe(200);
    expect(errorSpy).toHaveBeenCalledTimes(1);
    const logged = String(errorSpy.mock.calls[0]?.[0] ?? '');
    expect(logged).toContain('mail.resend.failed');
    expect(logged).toContain('HTTP_403');
    expect(logged).not.toContain('admin@demo.example');
    expect(logged).not.toContain('re_test_123');

    const auditRow = db.sqlite
      .prepare(
        "SELECT metadata_json FROM audit_logs WHERE action = 'AUTH_MAGIC_LINK_REQUESTED' ORDER BY created_at DESC LIMIT 1",
      )
      .get() as { metadata_json: string };
    const metadata = JSON.parse(auditRow.metadata_json) as Record<string, unknown>;
    expect(metadata).toEqual({
      mode: 'resend',
      deliveryStatus: 'failed',
      httpStatus: 403,
      errorCode: 'HTTP_403',
    });
  });
});
