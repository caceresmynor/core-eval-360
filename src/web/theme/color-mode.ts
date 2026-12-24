export const THEME_STORAGE_KEY = 'ce360_theme';

export type ColorMode = 'light' | 'dark';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface ThemeRootLike {
  readonly dataset: Record<string, string | undefined>;
}

/**
 * Resolves the active color mode.
 * Light Mode is always the corporate default unless the user explicitly chose `"dark"`.
 */
export function resolveColorMode(rawValue: string | null | undefined): ColorMode {
  return rawValue === 'dark' ? 'dark' : 'light';
}

export function toggleColorMode(current: ColorMode): ColorMode {
  return current === 'dark' ? 'light' : 'dark';
}

export function readStoredColorMode(storage?: StorageLike | null): ColorMode {
  if (!storage) return 'light';
  try {
    return resolveColorMode(storage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'light';
  }
}

export function persistColorMode(mode: ColorMode, storage?: StorageLike | null): void {
  if (!storage) return;
  try {
    storage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

export function applyColorMode(mode: ColorMode, root: ThemeRootLike): void {
  root.dataset['theme'] = mode;
}
