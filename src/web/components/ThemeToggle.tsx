import { Moon, Sun } from 'lucide-react';

import { es } from '../i18n/es';
import { useColorMode } from '../theme/theme-context';

export function ThemeToggle() {
  const { mode, toggle } = useColorMode();
  const isDark = mode === 'dark';
  const label = isDark ? es.theme.switchToLight : es.theme.switchToDark;

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className="border-brand-border bg-brand-surface text-brand-muted hover:bg-brand-background hover:text-brand-text rounded-brand inline-flex min-h-11 min-w-11 items-center justify-center border transition-colors"
    >
      {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  );
}
