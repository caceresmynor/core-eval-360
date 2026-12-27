import { DEFAULT_BRAND_THEME_PALETTE, isBrandThemePalette } from '../../shared/branding';
import type { BrandThemePalette } from '../../shared/types';

/**
 * Applies a curated White-Label brand theme palette using the `data-brand-theme`
 * attribute on `<html>`, driven exclusively by CSS rules in `src/web/styles.css`.
 * 100% CSP-compliant (zero inline `style` mutations).
 */
export function applyBrandPalette(
  palette: string | null | undefined,
  root: HTMLElement = document.documentElement,
): BrandThemePalette {
  const resolved: BrandThemePalette = isBrandThemePalette(palette) ? palette : DEFAULT_BRAND_THEME_PALETTE;
  root.setAttribute('data-brand-theme', resolved);
  return resolved;
}
