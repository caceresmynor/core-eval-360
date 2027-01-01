import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { WalkthroughProvider } from '../src/web/components/help/WalkthroughProvider';
import { es } from '../src/web/i18n/es';
import { RouterContext } from '../src/web/lib/router-context';
import { AdminPage } from '../src/web/pages/AdminPage';
import { LoginPage } from '../src/web/pages/LoginPage';
import { ThemeProvider } from '../src/web/theme/ThemeProvider';

describe('PROD-01: Frontend fail-closed demoMode SSR gating', () => {
  it('hides demo login card and preview banner when demoMode is false', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const routerValue = {
      pathname: '/login',
      search: '',
      navigate: () => {
        /* no-op */
      },
    };

    const loginHtml = renderToStaticMarkup(
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <RouterContext.Provider value={routerValue}>
            <LoginPage
              demoModeOverride={false}
              onAuthenticated={() => {
                /* no-op */
              }}
            />
          </RouterContext.Provider>
        </QueryClientProvider>
      </ThemeProvider>,
    );

    expect(loginHtml).not.toContain(es.auth.demoTitle);
    expect(loginHtml).not.toContain(es.auth.seedButton);
    expect(loginHtml).not.toContain(es.auth.previewCardTitle);
    expect(loginHtml).not.toContain('style=');
  });

  it('hides AdminPage demo buttons when demoMode is false and shows them when demoMode is true', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const routerValue = {
      pathname: '/admin',
      search: '',
      navigate: () => {
        /* no-op */
      },
    };

    const adminHtmlProd = renderToStaticMarkup(
      <QueryClientProvider client={queryClient}>
        <RouterContext.Provider value={routerValue}>
          <WalkthroughProvider
            role="ADMIN"
            isSuperadmin
            onNavigateToTour={() => {
              /* no-op */
            }}
          >
            <AdminPage
              userRole="ADMIN"
              isSuperadmin
              tenantName="Consultora Real"
              brandBadgeText="CR"
              demoModeOverride={false}
            />
          </WalkthroughProvider>
        </RouterContext.Provider>
      </QueryClientProvider>,
    );

    expect(adminHtmlProd).not.toContain(es.admin.demo.seedButton);
    expect(adminHtmlProd).not.toContain(es.admin.demo.resetButton);
    expect(adminHtmlProd).not.toContain('style=');

    const adminHtmlDemo = renderToStaticMarkup(
      <QueryClientProvider client={queryClient}>
        <RouterContext.Provider value={routerValue}>
          <WalkthroughProvider
            role="ADMIN"
            isSuperadmin
            onNavigateToTour={() => {
              /* no-op */
            }}
          >
            <AdminPage
              userRole="ADMIN"
              isSuperadmin
              tenantName="Organización Demo"
              brandBadgeText="360"
              demoModeOverride
            />
          </WalkthroughProvider>
        </RouterContext.Provider>
      </QueryClientProvider>,
    );

    expect(adminHtmlDemo).toContain(es.admin.demo.seedButton);
    expect(adminHtmlDemo).toContain(es.admin.demo.resetButton);
    expect(adminHtmlDemo).not.toContain('style=');
  });
});
