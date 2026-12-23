import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { createTestApp, testEnv } from './helpers';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function staticHeader(name: string): string | undefined {
  const content = readFileSync(join(ROOT, 'public', '_headers'), 'utf8');
  const prefix = `${name.toLowerCase()}:`;
  const line = content
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.toLowerCase().startsWith(prefix));
  return line?.slice(prefix.length).trim();
}

describe('security headers parity (API ↔ static SPA)', () => {
  it.each([
    'Content-Security-Policy',
    'Strict-Transport-Security',
    'X-Content-Type-Options',
    'X-Frame-Options',
    'Referrer-Policy',
    'Cross-Origin-Opener-Policy',
    'Cross-Origin-Resource-Policy',
  ])('%s is identical in public/_headers and the API middleware', async (name) => {
    const { app } = createTestApp();
    const res = await app.request('/api/health', {}, testEnv());
    expect(staticHeader(name)).toBeDefined();
    expect(staticHeader(name)).toBe(res.headers.get(name));
  });
});
