import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * Architecture Fitness Test (AGENTS.md §2 and §4).
 * Fails the build if the domain layer depends on infrastructure or if the
 * vulnerable `xlsx` package appears anywhere in the codebase or manifest.
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const DOMAIN = join(SRC, 'domain');
const SHARED = join(SRC, 'shared');

const FORBIDDEN_DOMAIN_SPECIFIERS: readonly { pattern: RegExp; reason: string }[] = [
  { pattern: /^hono(\/|$)|^@hono\//, reason: 'HTTP framework (hono)' },
  { pattern: /^drizzle-orm(\/|$)/, reason: 'ORM (drizzle-orm)' },
  { pattern: /^@cloudflare\//, reason: 'Cloudflare SDK (@cloudflare/*)' },
  { pattern: /^cloudflare:/, reason: 'Cloudflare runtime module (cloudflare:*)' },
  { pattern: /^xlsx(\/|$)/, reason: 'Vulnerable package (xlsx)' },
];

const XLSX_SPECIFIER = /^xlsx(\/|$)/;

// Static imports/exports, side-effect imports, dynamic import() and require().
const IMPORT_PATTERNS = [
  /\bfrom\s*['"]([^'"]+)['"]/g,
  /\bimport\s*['"]([^'"]+)['"]/g,
  /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
];

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return listSourceFiles(full);
    return /\.(c|m)?[jt]sx?$/.test(name) ? [full] : [];
  });
}

function extractSpecifiers(source: string): string[] {
  return IMPORT_PATTERNS.flatMap((pattern) => [...source.matchAll(pattern)].map((m) => m[1] ?? ''));
}

function rel(file: string): string {
  return relative(ROOT, file).split(sep).join('/');
}

describe('Architecture Fitness', () => {
  const domainFiles = listSourceFiles(DOMAIN);

  it('scans a non-empty domain layer', () => {
    expect(domainFiles.length).toBeGreaterThan(0);
  });

  it('detects forbidden specifiers (self-check of the scanner)', () => {
    const sample = [
      "import { Hono } from 'hono';",
      "import type { D1Database } from '@cloudflare/workers-types';",
      "export { sql } from 'drizzle-orm/sql';",
      "const m = await import('cloudflare:workers');",
      "const x = require('xlsx');",
    ].join('\n');
    const specifiers = extractSpecifiers(sample);
    expect(specifiers).toEqual(
      expect.arrayContaining([
        'hono',
        '@cloudflare/workers-types',
        'drizzle-orm/sql',
        'cloudflare:workers',
        'xlsx',
      ]),
    );
    for (const specifier of specifiers) {
      expect(FORBIDDEN_DOMAIN_SPECIFIERS.some(({ pattern }) => pattern.test(specifier))).toBe(true);
    }
  });

  it('src/domain does not import infrastructure packages', () => {
    const violations = domainFiles.flatMap((file) =>
      extractSpecifiers(readFileSync(file, 'utf8')).flatMap((specifier) =>
        FORBIDDEN_DOMAIN_SPECIFIERS.filter(({ pattern }) => pattern.test(specifier)).map(
          ({ reason }) => `${rel(file)} → '${specifier}' (${reason})`,
        ),
      ),
    );
    expect(violations, `Forbidden imports in src/domain:\n${violations.join('\n')}`).toEqual([]);
  });

  it('src/domain only imports relative modules inside src/domain or src/shared', () => {
    const violations = domainFiles.flatMap((file) =>
      extractSpecifiers(readFileSync(file, 'utf8')).flatMap((specifier) => {
        if (!specifier.startsWith('.')) return [`${rel(file)} → '${specifier}' (bare package import)`];
        const target = resolve(dirname(file), specifier);
        const allowed = target.startsWith(DOMAIN + sep) || target.startsWith(SHARED + sep);
        return allowed ? [] : [`${rel(file)} → '${specifier}' (outside domain/shared)`];
      }),
    );
    expect(violations, `Layer violations in src/domain:\n${violations.join('\n')}`).toEqual([]);
  });

  it('src/domain does not use Cloudflare-specific globals or ambient types', () => {
    const pattern = /\b(D1Database|KVNamespace|R2Bucket|ExecutionContext|Fetcher|DurableObject\w*)\b/;
    const violations = domainFiles.filter((file) => pattern.test(readFileSync(file, 'utf8'))).map(rel);
    expect(violations).toEqual([]);
  });

  it('no source file imports the vulnerable xlsx package', () => {
    const violations = listSourceFiles(SRC).flatMap((file) =>
      extractSpecifiers(readFileSync(file, 'utf8'))
        .filter((s) => XLSX_SPECIFIER.test(s))
        .map((s) => `${rel(file)} → '${s}'`),
    );
    expect(violations).toEqual([]);
  });

  it('package.json does not declare the xlsx package', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as Record<string, unknown>;
    const sections = new Set(['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']);
    const declared = Object.entries(pkg).flatMap(([key, value]) =>
      sections.has(key) && typeof value === 'object' && value !== null ? Object.keys(value) : [],
    );
    expect(declared).not.toContain('xlsx');
  });
});
