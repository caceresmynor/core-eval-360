import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AUTH } from '../src/shared/constants';
import type { ErrorEnvelope, SuccessEnvelope } from '../src/shared/envelope';
import { WebCryptoService } from '../src/infra/security/crypto';
import { createTestApp, FIXED_NOW, testEnv } from './helpers';
import { createTestSqliteDb, type TestSqliteDb } from './sqlite-d1';

function extractCookieHeader(res: Response): string {
  const setCookie = res.headers.get('set-cookie') ?? '';
  const match = /ce360_session=([^;]+)/.exec(setCookie);
  return match?.[1] ? `${AUTH.sessionCookieName}=${match[1]}` : '';
}

function extractTokenFromPreviewUrl(previewUrl: string): string {
  return new URL(previewUrl).searchParams.get('token') ?? '';
}

describe('SEC-01: Authentication, Magic Links, Sessions, PBKDF2 & Audit Logs', () => {
  let db: TestSqliteDb;

  beforeEach(() => {
    db = createTestSqliteDb({ migrate: true });
  });

  afterEach(() => {
    db.close();
  });

  it('completes Magic Link flow, sets HttpOnly cookie, blocks replay/expired tokens and enforces rate limit', async () => {
    let now = FIXED_NOW;
    const { app } = createTestApp({ clock: { now: () => now } });
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    // Seed demo org & users
    const seedRes = await app.request('/api/dev/seed', { method: 'POST' }, env);
    expect(seedRes.status).toBe(200);

    // 1. Request magic link
    const reqRes = await app.request(
      '/api/auth/magic-link',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.10' },
        body: JSON.stringify({ email: 'manager@demo.example' }),
      },
      env,
    );
    expect(reqRes.status).toBe(200);
    const reqBody = await reqRes.json<SuccessEnvelope<{ message: string; previewUrl?: string }>>();
    expect(reqBody.success).toBe(true);
    expect(reqBody.data.previewUrl).toBeDefined();

    const rawToken = extractTokenFromPreviewUrl(reqBody.data.previewUrl ?? '');
    expect(rawToken.length).toBeGreaterThanOrEqual(32);

    // Ensure raw token is NEVER stored in magic_link_tokens or audit_logs
    const storedTokens = db.sqlite.prepare('SELECT token_hash FROM magic_link_tokens').all() as {
      token_hash: string;
    }[];
    expect(storedTokens).toHaveLength(1);
    expect(storedTokens[0]?.token_hash).not.toBe(rawToken);
    expect(storedTokens[0]?.token_hash).toMatch(/^[0-9a-f]{64}$/);

    // 2. Verify magic link -> sets HttpOnly session cookie
    const verifyRes = await app.request(
      '/api/auth/verify',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': 'Vitest/1.0' },
        body: JSON.stringify({ token: rawToken }),
      },
      env,
    );
    expect(verifyRes.status).toBe(200);
    const setCookieHeader = verifyRes.headers.get('set-cookie') ?? '';
    expect(setCookieHeader).toContain(`${AUTH.sessionCookieName}=`);
    expect(setCookieHeader).toContain('HttpOnly');
    expect(setCookieHeader).toContain('SameSite=Lax');
    expect(setCookieHeader).toContain('Path=/');

    const cookie = extractCookieHeader(verifyRes);
    expect(cookie).not.toBe('');

    // 3. Authenticated /api/auth/me works
    const meRes = await app.request('/api/auth/me', { headers: { Cookie: cookie } }, env);
    expect(meRes.status).toBe(200);
    const meBody = await meRes.json<SuccessEnvelope<{ user: { email: string; role: string } }>>();
    expect(meBody.data.user.email).toBe('manager@demo.example');
    expect(meBody.data.user.role).toBe('MANAGER');

    // 4. Replay of the same magic link MUST fail with 401
    const replayRes = await app.request(
      '/api/auth/verify',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: rawToken }),
      },
      env,
    );
    expect(replayRes.status).toBe(401);

    // 5. Expired magic link MUST fail with 401
    const req2Res = await app.request(
      '/api/auth/magic-link',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.11' },
        body: JSON.stringify({ email: 'employee1@demo.example' }),
      },
      env,
    );
    const req2Body = await req2Res.json<SuccessEnvelope<{ previewUrl?: string }>>();
    const expiredToken = extractTokenFromPreviewUrl(req2Body.data.previewUrl ?? '');

    now += AUTH.magicLinkTtlMs + 1_000;
    const expiredRes = await app.request(
      '/api/auth/verify',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: expiredToken }),
      },
      env,
    );
    expect(expiredRes.status).toBe(401);

    // 6. Rate limiting: 5 requests within 15 min succeed, 6th returns 429
    for (let i = 0; i < AUTH.magicLinkRateMaxRequests; i += 1) {
      const okRes = await app.request(
        '/api/auth/magic-link',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.99' },
          body: JSON.stringify({ email: 'employee2@demo.example' }),
        },
        env,
      );
      expect(okRes.status).toBe(200);
    }

    const limitedRes = await app.request(
      '/api/auth/magic-link',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.99' },
        body: JSON.stringify({ email: 'employee2@demo.example' }),
      },
      env,
    );
    expect(limitedRes.status).toBe(429);
    const limitedBody = await limitedRes.json<ErrorEnvelope>();
    expect(limitedBody.error.code).toBe('TOO_MANY_REQUESTS');

    // 7. Audit logs populated without leaking raw tokens
    const auditRows = db.sqlite.prepare('SELECT action, metadata_json FROM audit_logs').all() as {
      action: string;
      metadata_json: string | null;
    }[];
    const actions = auditRows.map((r) => r.action);
    expect(actions).toContain('AUTH_MAGIC_LINK_REQUESTED');
    expect(actions).toContain('AUTH_LOGIN_SUCCESS');
    expect(JSON.stringify(auditRows)).not.toContain(rawToken);
    expect(JSON.stringify(auditRows)).not.toContain(expiredToken);
  });

  it('supports PBKDF2 password login and revokes session on logout', async () => {
    const crypto = new WebCryptoService();
    const { app } = createTestApp({ crypto });
    const env = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });

    await app.request('/api/dev/seed', { method: 'POST' }, env);

    const passwordHash = await crypto.hashPassword('Enterprise#2026!');
    db.sqlite
      .prepare('UPDATE users SET password_hash = ? WHERE email = ?')
      .run(passwordHash, 'admin@demo.example');

    // Wrong password -> 401
    const badRes = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@demo.example', password: 'WrongPassword123' }),
      },
      env,
    );
    expect(badRes.status).toBe(401);

    // Valid password -> 200 + session cookie
    const okRes = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@demo.example', password: 'Enterprise#2026!' }),
      },
      env,
    );
    expect(okRes.status).toBe(200);
    const cookie = extractCookieHeader(okRes);
    expect(cookie).not.toBe('');

    // Logout revokes session
    const logoutRes = await app.request(
      '/api/auth/logout',
      { method: 'POST', headers: { Cookie: cookie } },
      env,
    );
    expect(logoutRes.status).toBe(200);

    // Session cookie is now rejected
    const afterLogoutRes = await app.request('/api/auth/me', { headers: { Cookie: cookie } }, env);
    expect(afterLogoutRes.status).toBe(401);

    // Audit log contains AUTH_LOGOUT and never the password
    const auditRows = db.sqlite.prepare('SELECT action, metadata_json FROM audit_logs').all() as {
      action: string;
      metadata_json: string | null;
    }[];
    expect(auditRows.map((r) => r.action)).toContain('AUTH_LOGOUT');
    expect(JSON.stringify(auditRows)).not.toContain('Enterprise#2026!');
  });

  it('gates /api/auth/demo-users and hides previewUrl when DEMO_MODE is false', async () => {
    const { app } = createTestApp();
    const demoEnv = testEnv({ DEMO_MODE: 'true', EMAIL_MODE: 'preview', DB: db.d1 });
    await app.request('/api/dev/seed', { method: 'POST' }, demoEnv);

    // Enabled when DEMO_MODE=true
    const enabledRes = await app.request('/api/auth/demo-users', {}, demoEnv);
    expect(enabledRes.status).toBe(200);
    const enabledBody =
      await enabledRes.json<SuccessEnvelope<{ users: { email: string; role: string }[] }>>();
    expect(enabledBody.data.users).toHaveLength(5);

    // Blocked when DEMO_MODE=false
    const prodEnv = testEnv({ DEMO_MODE: 'false', EMAIL_MODE: 'preview', DB: db.d1 });
    const blockedRes = await app.request('/api/auth/demo-users', {}, prodEnv);
    expect(blockedRes.status).toBe(403);

    // No previewUrl leaked when DEMO_MODE=false
    const mlRes = await app.request(
      '/api/auth/magic-link',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@demo.example' }),
      },
      prodEnv,
    );
    expect(mlRes.status).toBe(200);
    const mlBody = await mlRes.json<SuccessEnvelope<{ message: string; previewUrl?: string }>>();
    expect(mlBody.data.previewUrl).toBeUndefined();
  });
});
