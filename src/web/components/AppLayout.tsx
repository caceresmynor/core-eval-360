import { Activity, ClipboardList, LogOut, ShieldCheck } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';

import type { UserRole } from '../../shared/types';
import { es } from '../i18n/es';
import type { AuthMeResponse } from '../lib/api-client';
import { useRouter } from '../lib/router-context';
import { applyBrandTheme, type BrandTheme } from '../theme/brand';
import { ThemeToggle } from './ThemeToggle';

const t = es;

function roleLabel(role: UserRole): string {
  switch (role) {
    case 'ADMIN':
      return t.roles.ADMIN;
    case 'MANAGER':
      return t.roles.MANAGER;
    case 'EMPLOYEE':
      return t.roles.EMPLOYEE;
  }
}

function parseBranding(brandingJson: string | null): BrandTheme | null {
  if (!brandingJson) return null;
  try {
    const parsed: unknown = JSON.parse(brandingJson);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
    const result: BrandTheme = {};
    const keys: (keyof BrandTheme)[] = [
      'primary',
      'primaryContrast',
      'background',
      'surface',
      'text',
      'muted',
      'border',
      'radius',
    ];
    for (const k of keys) {
      const val: unknown = Reflect.get(parsed, k);
      if (typeof val === 'string') {
        Reflect.set(result, k, val);
      }
    }
    return result;
  } catch {
    return null;
  }
}

interface AppLayoutProps {
  readonly auth: AuthMeResponse;
  readonly onLogout: () => Promise<void>;
  readonly loggingOut: boolean;
  readonly children: ReactNode;
}

export function AppLayout({ auth, onLogout, loggingOut, children }: AppLayoutProps) {
  const { pathname, navigate } = useRouter();
  const canAccessAdmin = auth.user.role === 'ADMIN' || auth.user.role === 'MANAGER';

  useEffect(() => {
    const theme = parseBranding(auth.tenant.brandingJson);
    if (theme) applyBrandTheme(theme);
  }, [auth.tenant.brandingJson]);

  const navItems: { path: string; label: string; icon: ReactNode }[] = [
    { path: '/evaluations', label: t.nav.evaluations, icon: <ClipboardList className="size-4" /> },
    ...(canAccessAdmin
      ? [{ path: '/admin', label: t.nav.admin, icon: <ShieldCheck className="size-4" /> }]
      : []),
    { path: '/status', label: t.nav.status, icon: <Activity className="size-4" /> },
  ];

  return (
    <div className="bg-brand-background text-brand-text flex min-h-dvh flex-col">
      <header className="no-print border-brand-border bg-brand-surface sticky top-0 z-30 border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => {
              navigate('/evaluations');
            }}
            className="flex min-h-11 min-w-0 items-center gap-3 text-left"
          >
            <div
              aria-hidden="true"
              className="bg-brand-primary text-brand-primary-contrast rounded-brand grid size-10 shrink-0 place-items-center text-sm font-bold tracking-tight"
            >
              360
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm leading-tight font-semibold sm:text-base">{auth.tenant.name}</p>
              <p className="text-brand-muted truncate text-xs">{t.app.productName}</p>
            </div>
          </button>

          <nav aria-label="Navegación principal" className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => {
              const active = pathname === item.path;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => {
                    navigate(item.path);
                  }}
                  className={`rounded-brand inline-flex min-h-11 items-center gap-2 px-3.5 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-brand-primary text-brand-primary-contrast'
                      : 'text-brand-muted hover:bg-brand-background hover:text-brand-text'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden text-right sm:block">
              <p className="max-w-44 truncate text-sm leading-tight font-medium">{auth.user.name}</p>
              <p className="text-brand-muted text-xs">{roleLabel(auth.user.role)}</p>
            </div>
            <ThemeToggle />
            <button
              type="button"
              onClick={() => {
                void onLogout();
              }}
              disabled={loggingOut}
              aria-label={t.nav.logout}
              className="border-brand-border text-brand-text hover:bg-brand-background rounded-brand inline-flex min-h-11 items-center gap-2 border px-3 text-sm font-medium transition-colors disabled:opacity-60"
            >
              <LogOut className="size-4" />
              <span className="hidden sm:inline">{loggingOut ? t.nav.loggingOut : t.nav.logout}</span>
            </button>
          </div>
        </div>

        <nav
          aria-label="Navegación móvil"
          className="border-brand-border flex items-center gap-1 overflow-x-auto border-t px-3 py-1.5 md:hidden"
        >
          {navItems.map((item) => {
            const active = pathname === item.path;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => {
                  navigate(item.path);
                }}
                className={`rounded-brand inline-flex min-h-11 shrink-0 items-center gap-1.5 px-3 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-brand-primary text-brand-primary-contrast'
                    : 'text-brand-muted hover:bg-brand-background hover:text-brand-text'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">{children}</main>

      <footer className="no-print text-brand-muted px-4 py-6 text-center text-xs">
        {t.footer.environment}
      </footer>
    </div>
  );
}
