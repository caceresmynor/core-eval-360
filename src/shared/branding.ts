import { BRAND_THEME_PALETTES } from './constants';
import type { BrandThemePalette, TenantBranding } from './types';

/**
 * Pure TypeScript White-Label branding utilities shared across domain, API, mailers and SPA.
 * Safe to import from `src/domain/` (zero external dependencies).
 */

export const DEFAULT_BRAND_SUBTITLE = 'Evaluación 360°' as const;
export const DEFAULT_BRAND_BADGE_TEXT = '360' as const;
export const DEFAULT_BRAND_THEME_PALETTE: BrandThemePalette = 'blue';

export interface BrandPaletteHexColors {
  readonly primary: string;
  readonly primaryHover: string;
  readonly softBg: string;
  readonly softText: string;
  readonly softBorder: string;
}

const PALETTE_SET: ReadonlySet<string> = new Set(BRAND_THEME_PALETTES);

/** WCAG AA compliant corporate colors per curated palette (used in HTML emails and UI references). */
export const BRAND_PALETTE_HEX: Readonly<Record<BrandThemePalette, BrandPaletteHexColors>> = {
  blue: {
    primary: '#2563eb',
    primaryHover: '#1d4ed8',
    softBg: '#eff6ff',
    softText: '#1d4ed8',
    softBorder: '#bfdbfe',
  },
  indigo: {
    primary: '#4f46e5',
    primaryHover: '#4338ca',
    softBg: '#eef2ff',
    softText: '#3730a3',
    softBorder: '#c7d2fe',
  },
  emerald: {
    primary: '#059669',
    primaryHover: '#047857',
    softBg: '#ecfdf5',
    softText: '#065f46',
    softBorder: '#a7f3d0',
  },
  teal: {
    primary: '#0d9488',
    primaryHover: '#0f766e',
    softBg: '#f0fdfa',
    softText: '#115e59',
    softBorder: '#99f6e4',
  },
  slate: {
    primary: '#334155',
    primaryHover: '#1e293b',
    softBg: '#f1f5f9',
    softText: '#1e293b',
    softBorder: '#cbd5e1',
  },
  rose: {
    primary: '#e11d48',
    primaryHover: '#be123c',
    softBg: '#fff1f2',
    softText: '#9f1239',
    softBorder: '#fecdd3',
  },
};

export function isBrandThemePalette(value: unknown): value is BrandThemePalette {
  return typeof value === 'string' && PALETTE_SET.has(value);
}

export function getBrandPaletteHex(palette: BrandThemePalette): BrandPaletteHexColors {
  switch (palette) {
    case 'blue':
      return BRAND_PALETTE_HEX.blue;
    case 'indigo':
      return BRAND_PALETTE_HEX.indigo;
    case 'emerald':
      return BRAND_PALETTE_HEX.emerald;
    case 'teal':
      return BRAND_PALETTE_HEX.teal;
    case 'slate':
      return BRAND_PALETTE_HEX.slate;
    case 'rose':
      return BRAND_PALETTE_HEX.rose;
  }
}

interface StoredBrandingPayload {
  subtitle?: unknown;
  badgeText?: unknown;
  themePalette?: unknown;
}

const BADGE_PATTERN = /^[A-Za-z0-9]{1,4}$/;

/**
 * Safely parses `tenants.branding_json` and merges it with defaults and the tenant's `name`.
 * Malformed JSON never throws — it gracefully falls back to corporate defaults.
 */
export function resolveTenantBranding(tenantName: string, brandingJson: string | null): TenantBranding {
  const organizationName = tenantName.trim() || 'Core Eval 360';
  let subtitle: string = DEFAULT_BRAND_SUBTITLE;
  let badgeText: string = DEFAULT_BRAND_BADGE_TEXT;
  let themePalette: BrandThemePalette = DEFAULT_BRAND_THEME_PALETTE;

  if (brandingJson && brandingJson.trim().length > 0) {
    try {
      const parsed: unknown = JSON.parse(brandingJson);
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const obj = parsed as StoredBrandingPayload;
        if (typeof obj.subtitle === 'string') {
          const trimmed = obj.subtitle.trim();
          if (trimmed.length >= 2 && trimmed.length <= 80) {
            subtitle = trimmed;
          }
        }
        if (typeof obj.badgeText === 'string') {
          const trimmed = obj.badgeText.trim();
          if (BADGE_PATTERN.test(trimmed)) {
            badgeText = trimmed;
          }
        }
        if (isBrandThemePalette(obj.themePalette)) {
          themePalette = obj.themePalette;
        }
      }
    } catch {
      // Ignore corrupt JSON and fall back safely to defaults.
    }
  }

  return {
    organizationName,
    subtitle,
    badgeText,
    themePalette,
  };
}

/**
 * Serializes the non-name branding fields stored in `tenants.branding_json`.
 * (`organizationName` is stored authoritatively in `tenants.name`.)
 */
export function serializeTenantBranding(branding: Omit<TenantBranding, 'organizationName'>): string {
  return JSON.stringify({
    subtitle: branding.subtitle.trim(),
    badgeText: branding.badgeText.trim(),
    themePalette: branding.themePalette,
  });
}
