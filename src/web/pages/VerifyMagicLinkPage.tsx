import { AlertCircle, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { es } from '../i18n/es';
import { ApiClientError, apiClient, type AuthMeResponse } from '../lib/api-client';
import { useRouter } from '../lib/router-context';

const t = es;

interface VerifyMagicLinkPageProps {
  readonly onAuthenticated: (auth: AuthMeResponse) => void;
}

export function VerifyMagicLinkPage({ onAuthenticated }: VerifyMagicLinkPageProps) {
  const { search, navigate } = useRouter();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const attemptedRef = useRef(false);

  useEffect(() => {
    if (attemptedRef.current) return;
    attemptedRef.current = true;

    const token = new URLSearchParams(search).get('token')?.trim();
    if (!token) {
      Promise.resolve()
        .then(() => {
          setErrorMessage(t.auth.verifyMissingToken);
        })
        .catch(() => undefined);
      return;
    }

    apiClient
      .verifyMagicLink(token)
      .then((auth) => {
        onAuthenticated(auth);
        navigate('/evaluations', { replace: true });
      })
      .catch((err: unknown) => {
        setErrorMessage(
          err instanceof ApiClientError ? err.message : 'El enlace de acceso es inválido o ya fue utilizado.',
        );
      });
  }, [navigate, onAuthenticated, search]);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-8">
      <section className="border-brand-border bg-brand-surface rounded-brand border p-6 text-center shadow-sm">
        {errorMessage ? (
          <>
            <div className="bg-brand-danger/10 text-brand-danger mx-auto grid size-12 place-items-center rounded-full">
              <AlertCircle className="size-6" />
            </div>
            <h1 className="mt-4 text-lg font-semibold">{t.auth.verifyErrorTitle}</h1>
            <p className="text-brand-muted mt-2 text-sm">{errorMessage}</p>
            <button
              type="button"
              onClick={() => {
                navigate('/login', { replace: true });
              }}
              className="bg-brand-primary text-brand-primary-contrast rounded-brand mt-5 min-h-11 w-full px-4 text-sm font-medium"
            >
              {t.auth.verifyBackToLogin}
            </button>
          </>
        ) : (
          <>
            <Loader2 className="text-brand-primary mx-auto size-10 animate-spin" />
            <h1 className="mt-4 text-lg font-semibold">{t.auth.verifyTitle}</h1>
            <p className="text-brand-muted mt-2 text-sm">{t.auth.verifyLoading}</p>
          </>
        )}
      </section>
    </div>
  );
}
