import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { AppLayout } from './components/AppLayout';
import type { TourId } from './components/help/walkthrough-steps';
import { WalkthroughProvider } from './components/help/WalkthroughProvider';
import { es } from './i18n/es';
import { apiClient, type AuthMeResponse } from './lib/api-client';
import { RouterProvider } from './lib/router';
import { useRouter } from './lib/router-context';
import { AdminPage } from './pages/AdminPage';
import { EvaluationsPage } from './pages/EvaluationsPage';
import { LoginPage } from './pages/LoginPage';
import { StatusPage } from './pages/StatusPage';
import { VerifyMagicLinkPage } from './pages/VerifyMagicLinkPage';
import { useEvaluationStore } from './stores/evaluation-store';
import { ThemeProvider } from './theme/ThemeProvider';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
    },
  },
});

function AppShell() {
  const { pathname, navigate } = useRouter();
  const qc = useQueryClient();
  const resetEvaluations = useEvaluationStore((s) => s.reset);
  const [loggingOut, setLoggingOut] = useState(false);

  const meQuery = useQuery({
    queryKey: ['auth-me'],
    queryFn: () => apiClient.fetchMe(),
    retry: false,
    staleTime: 60_000,
  });

  const auth: AuthMeResponse | null = meQuery.data ?? null;

  const handleAuthenticated = useCallback(
    (nextAuth: AuthMeResponse) => {
      resetEvaluations();
      qc.setQueryData(['auth-me'], nextAuth);
    },
    [qc, resetEvaluations],
  );

  const handleLogout = useCallback(async () => {
    setLoggingOut(true);
    try {
      await apiClient.logout();
    } catch {
      // Clear local state even if session already expired.
    } finally {
      resetEvaluations();
      qc.setQueryData(['auth-me'], null);
      qc.removeQueries({ queryKey: ['my-evaluations'] });
      qc.removeQueries({ queryKey: ['admin-projects'] });
      qc.removeQueries({ queryKey: ['admin-project-detail'] });
      setLoggingOut(false);
      navigate('/login', { replace: true });
    }
  }, [navigate, qc, resetEvaluations]);

  const handleNavigateToTour = useCallback(
    (tourId: TourId) => {
      const targetPath = tourId === 'admin' ? '/admin' : '/evaluations';
      if (pathname !== targetPath) {
        navigate(targetPath);
      }
    },
    [navigate, pathname],
  );

  // Route redirects once auth check resolves
  useEffect(() => {
    if (meQuery.isPending) return;
    if (pathname === '/auth/verify' || pathname === '/status') return;

    if (!auth) {
      if (pathname !== '/login') {
        navigate('/login', { replace: true });
      }
      return;
    }

    if (pathname === '/' || pathname === '/login') {
      navigate('/evaluations', { replace: true });
      return;
    }

    if (pathname === '/admin' && auth.user.role === 'EMPLOYEE') {
      navigate('/evaluations', { replace: true });
    }
  }, [auth, meQuery.isPending, navigate, pathname]);

  if (pathname === '/auth/verify') {
    return <VerifyMagicLinkPage onAuthenticated={handleAuthenticated} />;
  }

  if (pathname === '/status' && !auth) {
    return <StatusPage standalone />;
  }

  if (meQuery.isPending) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
        <Loader2 className="text-brand-primary size-8 animate-spin" />
        <p className="text-brand-muted mt-3 text-sm">{es.app.loadingSession}</p>
      </div>
    );
  }

  if (!auth) {
    return <LoginPage onAuthenticated={handleAuthenticated} />;
  }

  const canAccessAdmin = auth.user.role === 'ADMIN' || auth.user.role === 'MANAGER';
  const isSuperadmin = auth.isSuperadmin === true || auth.user.isSuperadmin === true;

  return (
    <WalkthroughProvider
      role={auth.user.role}
      isSuperadmin={isSuperadmin}
      onNavigateToTour={handleNavigateToTour}
    >
      <AppLayout auth={auth} onLogout={handleLogout} loggingOut={loggingOut}>
        {pathname === '/status' ? (
          <StatusPage />
        ) : pathname === '/admin' && canAccessAdmin ? (
          <AdminPage
            userRole={auth.user.role}
            tenantName={auth.tenant.name}
            brandBadgeText={auth.tenant.branding?.badgeText}
            isSuperadmin={isSuperadmin}
            activeTenantId={auth.activeTenantId ?? auth.tenant.id}
          />
        ) : (
          <EvaluationsPage userId={auth.user.id} />
        )}
      </AppLayout>
    </WalkthroughProvider>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <RouterProvider>
          <AppShell />
        </RouterProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
