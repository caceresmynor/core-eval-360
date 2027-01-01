import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';

import { z } from 'zod';

const BRAND_PALETTES = ['blue', 'indigo', 'emerald', 'teal', 'slate', 'rose'] as const;

const CONTROL_CHAR_PATTERN = /\p{Cc}/u;

function hasNoControlChars(value: string): boolean {
  return !CONTROL_CHAR_PATTERN.test(value);
}

export const prodBootstrapInputSchema = z.object({
  tenant: z
    .string()
    .trim()
    .min(2, 'El nombre de la organización debe tener al menos 2 caracteres.')
    .max(80, 'El nombre de la organización no puede superar 80 caracteres.')
    .refine(hasNoControlChars, 'El nombre de la organización contiene caracteres no permitidos.'),
  email: z
    .email('Correo electrónico inválido.')
    .trim()
    .toLowerCase()
    .max(160, 'El correo electrónico es demasiado largo.')
    .refine(hasNoControlChars, 'El correo electrónico contiene caracteres no permitidos.'),
  name: z
    .string()
    .trim()
    .min(2, 'El nombre del administrador debe tener al menos 2 caracteres.')
    .max(80, 'El nombre del administrador no puede superar 80 caracteres.')
    .refine(hasNoControlChars, 'El nombre del administrador contiene caracteres no permitidos.'),
  badge: z
    .string()
    .trim()
    .min(1, 'La insignia debe tener entre 1 y 4 caracteres alfanuméricos.')
    .max(4, 'La insignia debe tener entre 1 y 4 caracteres alfanuméricos.')
    .regex(/^[A-Za-z0-9]+$/, 'La insignia solo admite letras y números sin espacios.'),
  palette: z.enum(BRAND_PALETTES).default('blue'),
  subtitle: z
    .string()
    .trim()
    .min(2, 'El subtítulo debe tener al menos 2 caracteres.')
    .max(80, 'El subtítulo no puede superar 80 caracteres.')
    .refine(hasNoControlChars, 'El subtítulo contiene caracteres no permitidos.')
    .default('Evaluación 360°'),
});

export type ProdBootstrapInput = z.input<typeof prodBootstrapInputSchema>;

/** Escapes a validated string literal safely for SQLite / D1 single-quoted SQL literals. */
export function escapeSqlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

/** Builds a URL-safe slug from an organization name. */
export function slugifyTenantName(name: string): string {
  const normalized = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return normalized.length >= 2 ? normalized : 'tenant-root';
}

export interface GenerateBootstrapOptions {
  readonly tenantId?: string;
  readonly userId?: string;
  readonly nowMs?: number;
}

/**
 * Generates idempotent SQL (without `--` comments, ready for Cloudflare D1 Console
 * or `wrangler d1 execute`) to bootstrap the first tenant and SuperAdmin user.
 */
export function generateProdBootstrapSql(
  rawInput: ProdBootstrapInput,
  options: GenerateBootstrapOptions = {},
): string {
  const parsed = prodBootstrapInputSchema.parse(rawInput);
  const tenantId = options.tenantId ?? randomUUID();
  const userId = options.userId ?? randomUUID();
  const nowMs = options.nowMs ?? Date.now();
  const slug = slugifyTenantName(parsed.tenant);
  const brandingJson = JSON.stringify({
    organizationName: parsed.tenant,
    subtitle: parsed.subtitle,
    badgeText: parsed.badge.toUpperCase(),
    themePalette: parsed.palette,
  });

  const tenantSql = [
    'INSERT OR IGNORE INTO tenants (id, name, slug, branding_json, created_at, updated_at)',
    `VALUES (${escapeSqlString(tenantId)}, ${escapeSqlString(parsed.tenant)}, ${escapeSqlString(slug)}, ${escapeSqlString(brandingJson)}, ${String(nowMs)}, ${String(nowMs)});`,
  ].join(' ');

  const userSql = [
    'INSERT OR IGNORE INTO users (id, tenant_id, email, name, role, is_active, is_superadmin, whatsapp_only, created_at, updated_at)',
    `SELECT ${escapeSqlString(userId)}, id, ${escapeSqlString(parsed.email)}, ${escapeSqlString(parsed.name)}, 'ADMIN', 1, 1, 0, ${String(nowMs)}, ${String(nowMs)}`,
    `FROM tenants WHERE slug = ${escapeSqlString(slug)} LIMIT 1;`,
  ].join(' ');

  return `${tenantSql}\n${userSql}\n`;
}

function parseCliArgs(argv: readonly string[]): Map<string, string> {
  const args = new Map<string, string>();
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv.at(i);
    if (!token?.startsWith('--')) continue;
    const key = token.slice(2).trim();
    const next = argv.at(i + 1);
    if (!key || next === undefined || next.startsWith('--')) {
      throw new Error(`Falta valor para la opción --${key}`);
    }
    args.set(key, next);
    i += 1;
  }
  return args;
}

function isExecutedDirectly(): boolean {
  const entry = process.argv.at(1);
  if (!entry) return false;
  return import.meta.url === pathToFileURL(entry).href;
}

if (isExecutedDirectly()) {
  try {
    const raw = parseCliArgs(process.argv.slice(2));
    const sql = generateProdBootstrapSql({
      tenant: raw.get('tenant') ?? '',
      email: raw.get('email') ?? '',
      name: raw.get('name') ?? '',
      badge: raw.get('badge') ?? '360',
      palette: (raw.get('palette') ?? 'blue') as (typeof BRAND_PALETTES)[number],
      subtitle: raw.get('subtitle') ?? 'Evaluación 360°',
    });
    process.stdout.write(sql);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error al generar el SQL de bootstrap.';
    process.stderr.write(`${message}\n`);
    process.stderr.write(
      'Uso: node --experimental-strip-types scripts/generate-prod-bootstrap.ts --tenant "Mi Consultora" --email "admin@dominio.example" --name "Nombre Admin" --badge "C360" --palette "blue"\n',
    );
    process.exitCode = 1;
  }
}
