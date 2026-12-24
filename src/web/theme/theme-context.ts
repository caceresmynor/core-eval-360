import { createContext, useContext } from 'react';

import type { ColorMode } from './color-mode';

export interface ThemeContextValue {
  readonly mode: ColorMode;
  readonly toggle: () => void;
  readonly setMode: (next: ColorMode) => void;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useColorMode(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useColorMode must be used within a ThemeProvider');
  }
  return ctx;
}
