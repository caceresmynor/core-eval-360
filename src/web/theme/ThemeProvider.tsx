import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import {
  applyColorMode,
  persistColorMode,
  readStoredColorMode,
  toggleColorMode,
  type ColorMode,
} from './color-mode';
import { ThemeContext } from './theme-context';

interface ThemeProviderProps {
  readonly children: ReactNode;
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const [mode, setModeState] = useState<ColorMode>(() =>
    readStoredColorMode(typeof window !== 'undefined' ? window.localStorage : null),
  );

  useEffect(() => {
    applyColorMode(mode, document.documentElement);
    persistColorMode(mode, window.localStorage);
  }, [mode]);

  const setMode = useCallback((next: ColorMode) => {
    setModeState(next);
  }, []);

  const toggle = useCallback(() => {
    setModeState((prev) => toggleColorMode(prev));
  }, []);

  const value = useMemo(() => ({ mode, toggle, setMode }), [mode, setMode, toggle]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
