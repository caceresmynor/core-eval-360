import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Database, KeyRound, Mail, Sparkles } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';

import type { UserRole } from '../../shared/types';
import { fetchHealth } from '../api/health';
import { ThemeToggle } from '../components/ThemeToggle';
import { es } from '../i18n/es';
import { ApiClientError, apiClient, type AuthMeResponse } from '../lib/api-client';
import { useRouter } from '../lib/router-context';

const t = es;

function roleBadgeClass(role: UserRole): string {
  switch (role) {
    case 'ADMIN':
      return 'bg-brand-primary/15 text-brand-primary';
    case 'MANAGER':
      return 'bg-brand-warning/15 text-brand-warning';
    case 'EMPLOYEE':
      return 'bg-brand-success/15 text-brand-success';
  }
}

interface LoginPageProps {
  readonly onAuthenticated: (auth: AuthMeResponse) => void;
  readonly demoModeOverride?: boolean | undefined;
}

export function LoginPage({ onAuthenticated, demoModeOverride }: LoginPageProps) {
  const { navigate } = useRouter();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'magic' | 'password'>('magic');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [enteringEmail, setEnteringEmail] = useState<string | null>(null);

  // Fail-closed: assume demo mode is OFF until /api/health explicitly confirms demoMode === true.
  const healthQuery = useQuery({
    queryKey: ['app-health'],
    queryFn: ({ signal }) => fetchHealth(signal),
    enabled: demoModeOverride === undefined,
    retry: false,
    staleTime: 60_000,
  });

  const demoMode = demoModeOverride ?? healthQuery.data?.demoMode === true;

  const demoUsersQuery = useQuery({
    queryKey: ['demo-users'],
    queryFn: () => apiClient.fetchDemoUsers(),
    enabled: demoMode,
    retry: false,
  });

  const handleMagicLinkSubmit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setInfoMessage(null);
    setPreviewUrl(null);
    try {
      const result = await apiClient.requestMagicLink(email.trim());
      setInfoMessage(result.message);
      if (demoMode && result.previewUrl) {
        setPreviewUrl(result.previewUrl);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'No se pudo solicitar el enlace de acceso.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordSubmit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const auth = await apiClient.loginWithPassword(email.trim(), password);
      onAuthenticated(auth);
      navigate('/evaluations', { replace: true });
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'No se pudo iniciar sesión.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyPreview = async () => {
    if (!previewUrl) return;
    try {
      await navigator.clipboard.writeText(previewUrl);
      setCopied(true);
      window.setTimeout(() => {
        setCopied(false);
      }, 2_000);
    } catch {
      // Clipboard API may be unavailable on non-HTTPS origins.
    }
  };

  const handleEnterPreviewUrl = () => {
    if (!previewUrl) return;
    const parsed = new URL(previewUrl, window.location.origin);
    navigate(`${parsed.pathname}${parsed.search}`);
  };

  const handleSeedDemo = async () => {
    setSeeding(true);
    setErrorMessage(null);
    try {
      await apiClient.runDemoSeed();
      await queryClient.invalidateQueries({ queryKey: ['demo-users'] });
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'No se pudieron cargar los datos de demostración.',
      );
    } finally {
      setSeeding(false);
    }
  };

  const handleOneClickDemoLogin = async (demoEmail: string) => {
    setEnteringEmail(demoEmail);
    setErrorMessage(null);
    try {
      const link = await apiClient.requestMagicLink(demoEmail);
      if (!link.previewUrl) {
        setInfoMessage(link.message);
        return;
      }
      const token = new URL(link.previewUrl, window.location.origin).searchParams.get('token');
      if (!token) {
        throw new Error('No se recibió un token de acceso válido.');
      }
      const auth = await apiClient.verifyMagicLink(token);
      onAuthenticated(auth);
      navigate('/evaluations', { replace: true });
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'No se pudo iniciar la sesión de demostración.',
      );
    } finally {
      setEnteringEmail(null);
    }
  };

  const showDemoCard = demoMode && demoUsersQuery.isSuccess;
  const demoUsers = demoUsersQuery.data?.users ?? [];

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center px-4 py-8 sm:px-6">
      <header className="mb-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            aria-hidden="true"
            className="bg-brand-primary text-brand-primary-contrast rounded-brand grid size-11 place-items-center text-base font-bold"
          >
            360
          </div>
          <div>
            <p className="text-base leading-tight font-semibold">{t.app.productName}</p>
            <p className="text-brand-muted text-xs">{t.app.tagline}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              navigate('/status');
            }}
            className="text-brand-muted hover:text-brand-text min-h-11 px-2 text-xs font-medium underline-offset-4 hover:underline"
          >
            {t.auth.statusLink}
          </button>
          <ThemeToggle />
        </div>
      </header>

      <section className="border-brand-border bg-brand-surface rounded-brand border p-5 shadow-sm sm:p-6">
        <h1 className="text-xl font-semibold tracking-tight">{t.auth.title}</h1>
        <p className="text-brand-muted mt-1 text-sm">{t.auth.subtitle}</p>

        <div
          role="tablist"
          aria-label="Método de acceso"
          className="bg-brand-background rounded-brand mt-5 grid grid-cols-2 gap-1 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'magic'}
            onClick={() => {
              setTab('magic');
              setErrorMessage(null);
            }}
            className={`rounded-brand inline-flex min-h-11 items-center justify-center gap-2 px-3 text-xs font-medium transition-colors sm:text-sm ${
              tab === 'magic'
                ? 'bg-brand-surface text-brand-text shadow-xs'
                : 'text-brand-muted hover:text-brand-text'
            }`}
          >
            <Mail className="size-4" />
            <span>{t.auth.tabMagicLink}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'password'}
            onClick={() => {
              setTab('password');
              setErrorMessage(null);
            }}
            className={`rounded-brand inline-flex min-h-11 items-center justify-center gap-2 px-3 text-xs font-medium transition-colors sm:text-sm ${
              tab === 'password'
                ? 'bg-brand-surface text-brand-text shadow-xs'
                : 'text-brand-muted hover:text-brand-text'
            }`}
          >
            <KeyRound className="size-4" />
            <span>{t.auth.tabPassword}</span>
          </button>
        </div>

        {errorMessage && (
          <p
            role="alert"
            className="border-brand-danger/30 bg-brand-danger/10 text-brand-danger rounded-brand mt-4 border px-3.5 py-2.5 text-sm"
          >
            {errorMessage}
          </p>
        )}

        {infoMessage && (
          <p
            role="status"
            className="border-brand-success/30 bg-brand-success/10 text-brand-success rounded-brand mt-4 border px-3.5 py-2.5 text-sm"
          >
            {infoMessage}
          </p>
        )}

        {tab === 'magic' ? (
          <form
            onSubmit={(e) => {
              void handleMagicLinkSubmit(e);
            }}
            className="mt-5 space-y-4"
          >
            <div>
              <label htmlFor="magic-email" className="block text-sm font-medium">
                {t.auth.emailLabel}
              </label>
              <input
                id="magic-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                }}
                placeholder={t.auth.emailPlaceholder}
                className="border-brand-border bg-brand-background rounded-brand focus:border-brand-primary mt-1.5 min-h-11 w-full border px-3.5 text-sm outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="bg-brand-primary text-brand-primary-contrast rounded-brand min-h-11 w-full px-4 text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {submitting ? t.auth.sendingMagicLink : t.auth.sendMagicLink}
            </button>
          </form>
        ) : (
          <form
            onSubmit={(e) => {
              void handlePasswordSubmit(e);
            }}
            className="mt-5 space-y-4"
          >
            <div>
              <label htmlFor="pwd-email" className="block text-sm font-medium">
                {t.auth.emailLabel}
              </label>
              <input
                id="pwd-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                }}
                placeholder={t.auth.emailPlaceholder}
                className="border-brand-border bg-brand-background rounded-brand focus:border-brand-primary mt-1.5 min-h-11 w-full border px-3.5 text-sm outline-none"
              />
            </div>
            <div>
              <label htmlFor="pwd-input" className="block text-sm font-medium">
                {t.auth.passwordLabel}
              </label>
              <input
                id="pwd-input"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                }}
                placeholder={t.auth.passwordPlaceholder}
                className="border-brand-border bg-brand-background rounded-brand focus:border-brand-primary mt-1.5 min-h-11 w-full border px-3.5 text-sm outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="bg-brand-primary text-brand-primary-contrast rounded-brand min-h-11 w-full px-4 text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {submitting ? t.auth.loggingIn : t.auth.loginButton}
            </button>
          </form>
        )}

        {demoMode && previewUrl && (
          <div className="border-brand-primary/30 bg-brand-primary/5 rounded-brand mt-5 border p-4">
            <p className="text-brand-primary text-sm font-semibold">{t.auth.previewCardTitle}</p>
            <p className="text-brand-muted mt-1 text-xs">{t.auth.previewCardHint}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleEnterPreviewUrl}
                className="bg-brand-primary text-brand-primary-contrast rounded-brand min-h-11 flex-1 px-4 text-sm font-medium"
              >
                {t.auth.enterDirectly}
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleCopyPreview();
                }}
                className="border-brand-border bg-brand-surface text-brand-text rounded-brand inline-flex min-h-11 items-center gap-1.5 border px-3.5 text-sm font-medium"
              >
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                <span>{copied ? t.auth.copied : t.auth.copyLink}</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {showDemoCard && (
        <section className="border-brand-border bg-brand-surface rounded-brand mt-5 border p-5 shadow-sm sm:p-6">
          <div className="flex items-center gap-2">
            <Sparkles className="text-brand-primary size-4" />
            <h2 className="text-sm font-semibold">{t.auth.demoTitle}</h2>
          </div>
          <p className="text-brand-muted mt-1 text-xs">{t.auth.demoSubtitle}</p>

          {demoUsers.length === 0 ? (
            <div className="mt-4">
              <p className="text-brand-muted text-sm">{t.auth.demoEmpty}</p>
              <button
                type="button"
                onClick={() => {
                  void handleSeedDemo();
                }}
                disabled={seeding}
                className="bg-brand-primary text-brand-primary-contrast rounded-brand mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 text-sm font-medium disabled:opacity-60"
              >
                <Database className="size-4" />
                <span>{seeding ? t.auth.seedingButton : t.auth.seedButton}</span>
              </button>
            </div>
          ) : (
            <ul className="divide-brand-border mt-3 divide-y">
              {demoUsers.map((u) => {
                const isEntering = enteringEmail === u.email;
                return (
                  <li key={u.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-medium">{u.name}</p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${roleBadgeClass(u.role)}`}
                        >
                          {u.role}
                        </span>
                      </div>
                      <p className="text-brand-muted truncate text-xs">{u.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void handleOneClickDemoLogin(u.email);
                      }}
                      disabled={enteringEmail !== null}
                      className="border-brand-border hover:bg-brand-background rounded-brand min-h-11 shrink-0 border px-3.5 text-sm font-medium disabled:opacity-60"
                    >
                      {isEntering ? t.auth.enteringOneClick : t.auth.enterOneClick}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
