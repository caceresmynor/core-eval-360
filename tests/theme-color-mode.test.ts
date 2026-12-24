import { describe, expect, it } from 'vitest';

import {
  THEME_STORAGE_KEY,
  applyColorMode,
  persistColorMode,
  readStoredColorMode,
  resolveColorMode,
  toggleColorMode,
  type StorageLike,
} from '../src/web/theme/color-mode';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

describe('Light-First color mode helpers (FRONT-04)', () => {
  it('defaults to "light" when no preference or invalid preference is stored', () => {
    expect(resolveColorMode(null)).toBe('light');
    expect(resolveColorMode(undefined)).toBe('light');
    expect(resolveColorMode('')).toBe('light');
    expect(resolveColorMode('system')).toBe('light');
    expect(resolveColorMode('light')).toBe('light');
  });

  it('resolves "dark" only when explicitly set', () => {
    expect(resolveColorMode('dark')).toBe('dark');
  });

  it('reads and persists preference under the non-sensitive ce360_theme key', () => {
    const storage = createMemoryStorage();
    expect(THEME_STORAGE_KEY).toBe('ce360_theme');
    expect(readStoredColorMode(storage)).toBe('light');

    persistColorMode('dark', storage);
    expect(storage.getItem('ce360_theme')).toBe('dark');
    expect(readStoredColorMode(storage)).toBe('dark');

    persistColorMode('light', storage);
    expect(readStoredColorMode(storage)).toBe('light');
  });

  it('toggles cleanly between light and dark', () => {
    expect(toggleColorMode('light')).toBe('dark');
    expect(toggleColorMode('dark')).toBe('light');
  });

  it('applies data-theme attribute without inline styles', () => {
    const root = { dataset: {} as Record<string, string | undefined> };
    applyColorMode('light', root);
    expect(root.dataset['theme']).toBe('light');

    applyColorMode('dark', root);
    expect(root.dataset['theme']).toBe('dark');
  });
});
