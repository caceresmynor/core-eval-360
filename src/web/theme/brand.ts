/**
 * Runtime White-Label theming. Tokens are applied through the CSSOM
 * (`style.setProperty`), which is compatible with the strict CSP (no inline
 * `<style>` blocks). Tenant themes will be loaded by FRONT-01.
 */
export interface BrandTheme {
  primary?: string;
  primaryContrast?: string;
  background?: string;
  surface?: string;
  text?: string;
  muted?: string;
  border?: string;
  radius?: string;
}

const TOKEN_ENTRIES: readonly [string, (theme: BrandTheme) => string | undefined][] = [
  ['--brand-primary', (t) => t.primary],
  ['--brand-primary-contrast', (t) => t.primaryContrast],
  ['--brand-background', (t) => t.background],
  ['--brand-surface', (t) => t.surface],
  ['--brand-text', (t) => t.text],
  ['--brand-muted', (t) => t.muted],
  ['--brand-border', (t) => t.border],
  ['--brand-radius', (t) => t.radius],
];

// Simple linear-time patterns to block CSS injection via tenant config.
const HEX_COLOR = /^#[0-9a-fA-F]{3,8}$/;
const FUNC_COLOR = /^(rgb|rgba|hsl|hsla)\([0-9\s.,%deg/]+\)$/;
const CSS_LENGTH_INT = /^[0-9]+(px|rem|em)$/;
const CSS_LENGTH_DEC = /^[0-9]+\.[0-9]+(px|rem|em)$/;

function isSafeTokenValue(value: string): boolean {
  return (
    HEX_COLOR.test(value) ||
    FUNC_COLOR.test(value) ||
    CSS_LENGTH_INT.test(value) ||
    CSS_LENGTH_DEC.test(value)
  );
}

export function applyBrandTheme(theme: BrandTheme, root: HTMLElement = document.documentElement): void {
  for (const [token, read] of TOKEN_ENTRIES) {
    const value = read(theme);
    if (value !== undefined && isSafeTokenValue(value)) {
      root.style.setProperty(token, value);
    }
  }
}
