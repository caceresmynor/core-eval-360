import { Activity, ClipboardList, HelpCircle, LogOut, ShieldCheck } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';

import { resolveTenantBranding } from '../../shared/branding';
import type { UserRole } from '../../shared/types';
import { useWalkthrough } from '../hooks/useWalkthrough';
import { es } from '../i18n/es';
import type { AuthMeResponse } from '../lib/api-client';
import { useRouter } from '../lib/router-context';
import { applyBrandPalette } from '../theme/brand';
import { GuidedWalkthrough } from './help/GuidedWalkthrough';
import { HelpGuideModal } from './help/HelpGuideModal';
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

interface AppLayoutProps {
  readonly auth: AuthMeResponse;
  readonly onLogout: () => Promise<void>;
  readonly loggingOut: boolean;
  readonly children: ReactNode;
}

export function AppLayout({ auth, onLogout, loggingOut, children }: AppLayoutProps) {
  const { pathname, navigate } = useRouter();
  const walkthrough = useWalkthrough();
  const canAccessAdmin = auth.user.role === 'ADMIN' || auth.user.role === 'MANAGER';
  const isSuperadmin = auth.isSuperadmin === true || auth.user.isSuperadmin === true;
  const branding = auth.tenant.branding ?? resolveTenantBranding(auth.tenant.name, auth.tenant.brandingJson);

  useEffect(() => {
    applyBrandPalette(branding.themePalette);
  }, [branding.themePalette]);

  const navItems: { path: string; label: string; icon: ReactNode }[] = [
    { path: '/evaluations', label: t.nav.evaluations, icon: <ClipboardList className="size-4" /> },
    ...(canAccessAdmin
      ? [{ path: '/admin', label: t.nav.admin, icon: <ShieldCheck className="size-4" /> }]
      : []),
    { path: '/status', label: t.nav.status, icon: <Activity className="size-4" /> },
  ];

  return (
    <div className="bg-brand-background text-brand-text flex min-h-dvh flex-col print:block print:min-h-0">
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
              {branding.badgeText}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm leading-tight font-semibold sm:text-base">
                {branding.organizationName}
              </p>
              <p className="text-brand-muted truncate text-xs">{branding.subtitle}</p>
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
            <button
              type="button"
              onClick={walkthrough.openGuide}
              aria-label={t.help.headerButtonAriaLabel}
              title={t.help.headerButtonAriaLabel}
              className="border-brand-border bg-brand-surface text-brand-muted hover:bg-brand-background hover:text-brand-text rounded-brand inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 border px-2.5 text-xs font-medium transition-colors print:hidden"
            >
              <HelpCircle className="size-4 shrink-0" />
              <span className="hidden lg:inline">{t.help.headerButtonLabel}</span>
            </button>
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

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 print:p-0">{children}</main>

      <footer className="no-print text-brand-muted px-4 py-6 text-center text-xs">
        {t.footer.environment}
      </footer>

      <HelpGuideModal
        isOpen={walkthrough.isGuideOpen}
        role={auth.user.role}
        isSuperadmin={isSuperadmin}
        adminStatus={walkthrough.adminStatus}
        evaluatorStatus={walkthrough.evaluatorStatus}
        onClose={walkthrough.closeGuide}
        onStartTour={walkthrough.start}
        onResetTours={walkthrough.reset}
      />

      {walkthrough.activeTour && (
        <GuidedWalkthrough
          steps={walkthrough.steps}
          stepIndex={walkthrough.stepIndex}
          onPrev={walkthrough.prev}
          onNext={walkthrough.next}
          onClose={() => {
            walkthrough.close(false);
          }}
        />
      )}
    </div>
  );
}
