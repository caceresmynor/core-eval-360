import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { GuidedWalkthrough } from '../src/web/components/help/GuidedWalkthrough';
import { HelpGuideModal } from '../src/web/components/help/HelpGuideModal';
import {
  clearTourStatuses,
  getWalkthroughSteps,
  readTourStatus,
  TOUR_TARGET_IDS,
  WALKTHROUGH_STORAGE_KEYS,
  writeTourStatus,
  type StorageLike,
} from '../src/web/components/help/walkthrough-steps';
import { WelcomeTourBanner } from '../src/web/components/help/WelcomeTourBanner';
import walkthroughProviderSource from '../src/web/components/help/WalkthroughProvider.tsx?raw';
import { es } from '../src/web/i18n/es';
import { getAdminPermissions } from '../src/web/lib/admin-helpers';
import adminPageSource from '../src/web/pages/AdminPage.tsx?raw';
import evaluationsPageSource from '../src/web/pages/EvaluationsPage.tsx?raw';

describe('UX-01: Help Guide & Native Interactive Walkthrough', () => {
  it('defines accurate role-aware steps with valid targets and Spanish i18n copy', () => {
    const superadminSteps = getWalkthroughSteps('admin', { isSuperadmin: true, role: 'ADMIN' });
    const regularAdminSteps = getWalkthroughSteps('admin', { isSuperadmin: false, role: 'ADMIN' });
    const managerSteps = getWalkthroughSteps('admin', { isSuperadmin: false, role: 'MANAGER' });
    const evaluatorSteps = getWalkthroughSteps('evaluator');

    const superadminTabs = getAdminPermissions('ADMIN', true).availableTabs;
    const regularAdminTabs = getAdminPermissions('ADMIN', false).availableTabs;
    const validTargets = new Set<string>(Object.values(TOUR_TARGET_IDS));

    expect(superadminSteps).toHaveLength(6);
    expect(superadminSteps[0]?.adminTab).toBe('consultancy');
    expect(superadminSteps.map((s) => s.adminTab)).toEqual([
      'consultancy',
      'projects',
      'questionnaire',
      'import',
      'reports',
      'branding',
    ]);

    expect(regularAdminSteps).toHaveLength(5);
    expect(regularAdminSteps.some((s) => s.adminTab === 'consultancy')).toBe(false);

    expect(managerSteps).toHaveLength(1);
    expect(managerSteps[0]?.adminTab).toBe('projects');

    expect(evaluatorSteps).toHaveLength(3);
    expect(evaluatorSteps.map((s) => s.targetId)).toEqual([
      TOUR_TARGET_IDS.evaluatorAssignments,
      TOUR_TARGET_IDS.evaluatorDualView,
      TOUR_TARGET_IDS.evaluatorContent,
    ]);

    for (const step of superadminSteps) {
      expect(validTargets.has(step.targetId)).toBe(true);
      expect(step.adminTab && superadminTabs.includes(step.adminTab)).toBe(true);
      expect(step.title.trim().length).toBeGreaterThan(0);
      expect(step.description.trim().length).toBeGreaterThan(0);
    }

    for (const step of regularAdminSteps) {
      expect(step.adminTab && regularAdminTabs.includes(step.adminTab)).toBe(true);
    }

    for (const step of evaluatorSteps) {
      expect(validTargets.has(step.targetId)).toBe(true);
      expect(step.title.trim().length).toBeGreaterThan(0);
      expect(step.description.trim().length).toBeGreaterThan(0);
    }
  });

  it('renders HelpGuideModal SSR cleanly with accessibility attributes, print:hidden, and zero inline styles', () => {
    const adminHtml = renderToStaticMarkup(
      <HelpGuideModal
        isOpen
        role="ADMIN"
        isSuperadmin
        adminStatus="pending"
        evaluatorStatus="completed"
        onClose={() => {
          /* no-op */
        }}
        onStartTour={() => {
          /* no-op */
        }}
        onResetTours={() => {
          /* no-op */
        }}
      />,
    );

    expect(adminHtml).toContain('role="dialog"');
    expect(adminHtml).toContain('aria-modal="true"');
    expect(adminHtml).toContain('print:hidden');
    expect(adminHtml).toContain(es.help.guideModalTitle);
    expect(adminHtml).toContain('Modo Consultora');
    expect(adminHtml).toContain(es.help.startAdminTour);
    expect(adminHtml).toContain(es.help.repeatEvaluatorTour);
    expect(adminHtml).not.toContain('style=');

    const employeeHtml = renderToStaticMarkup(
      <HelpGuideModal
        isOpen
        role="EMPLOYEE"
        isSuperadmin={false}
        adminStatus="pending"
        evaluatorStatus="pending"
        onClose={() => {
          /* no-op */
        }}
        onStartTour={() => {
          /* no-op */
        }}
      />,
    );

    expect(employeeHtml).not.toContain(es.help.adminSectionTitle);
    expect(employeeHtml).toContain(es.help.evaluatorSectionTitle);
    expect(employeeHtml).toContain(es.help.startEvaluatorTour);
    expect(employeeHtml).not.toContain('style=');

    const closedHtml = renderToStaticMarkup(
      <HelpGuideModal
        isOpen={false}
        role="ADMIN"
        isSuperadmin={false}
        adminStatus="pending"
        evaluatorStatus="pending"
        onClose={() => {
          /* no-op */
        }}
        onStartTour={() => {
          /* no-op */
        }}
      />,
    );
    expect(closedHtml).toBe('');
  });

  it('renders GuidedWalkthrough and WelcomeTourBanner SSR cleanly with discrete segments, print:hidden, and zero inline styles', () => {
    const steps = getWalkthroughSteps('admin', { isSuperadmin: true, role: 'ADMIN' });
    const dockHtml = renderToStaticMarkup(
      <GuidedWalkthrough
        steps={steps}
        stepIndex={1}
        onPrev={() => {
          /* no-op */
        }}
        onNext={() => {
          /* no-op */
        }}
        onClose={() => {
          /* no-op */
        }}
      />,
    );

    expect(dockHtml).toContain('role="dialog"');
    expect(dockHtml).toContain('aria-label="Proyectos, Ponderación y Distribución"');
    expect(dockHtml).toContain('Paso 2 de 6');
    expect(dockHtml).toContain('print:hidden');
    expect(dockHtml).toContain(es.help.prev);
    expect(dockHtml).toContain(es.help.next);
    expect(dockHtml).toContain(es.help.closeTour);
    expect(dockHtml).not.toContain('style=');

    const lastDockHtml = renderToStaticMarkup(
      <GuidedWalkthrough
        steps={steps}
        stepIndex={steps.length - 1}
        onPrev={() => {
          /* no-op */
        }}
        onNext={() => {
          /* no-op */
        }}
        onClose={() => {
          /* no-op */
        }}
      />,
    );
    expect(lastDockHtml).toContain('Paso 6 de 6');
    expect(lastDockHtml).toContain(es.help.finish);
    expect(lastDockHtml).not.toContain('style=');

    const bannerHtml = renderToStaticMarkup(
      <WelcomeTourBanner
        tourId="admin"
        onStart={() => {
          /* no-op */
        }}
        onDismiss={() => {
          /* no-op */
        }}
      />,
    );
    expect(bannerHtml).toContain('print:hidden');
    expect(bannerHtml).toContain(es.help.welcomeTitle);
    expect(bannerHtml).toContain(es.help.welcomeStart);
    expect(bannerHtml).toContain(es.help.welcomeDismiss);
    expect(bannerHtml).not.toContain('style=');
  });

  it('handles localStorage persistence safely in SSR, missing storage, and throwing storage environments', () => {
    // Missing storage (e.g., SSR)
    expect(readTourStatus('admin', null)).toBe('pending');
    expect(writeTourStatus('admin', 'completed', null)).toBe(false);
    expect(clearTourStatuses(null)).toBe(false);

    // Throwing storage (e.g., blocked cookies / private mode)
    const throwingStorage: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    expect(readTourStatus('evaluator', throwingStorage)).toBe('pending');
    expect(writeTourStatus('evaluator', 'dismissed', throwingStorage)).toBe(false);
    expect(clearTourStatuses(throwingStorage)).toBe(false);

    // Working in-memory storage
    const map = new Map<string, string>();
    const memoryStorage: StorageLike = {
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => {
        map.set(key, value);
      },
      removeItem: (key) => {
        map.delete(key);
      },
    };

    expect(writeTourStatus('admin', 'completed', memoryStorage)).toBe(true);
    expect(map.get(WALKTHROUGH_STORAGE_KEYS.admin)).toBe('completed');
    expect(readTourStatus('admin', memoryStorage)).toBe('completed');
    expect(readTourStatus('evaluator', memoryStorage)).toBe('pending');

    expect(writeTourStatus('evaluator', 'dismissed', memoryStorage)).toBe(true);
    expect(readTourStatus('evaluator', memoryStorage)).toBe('dismissed');

    expect(clearTourStatuses(memoryStorage)).toBe(true);
    expect(readTourStatus('admin', memoryStorage)).toBe('pending');
    expect(readTourStatus('evaluator', memoryStorage)).toBe('pending');
  });

  it('UX-02: aligns walkthrough scroll to section start below sticky header with bottom dock clearance', () => {
    expect(walkthroughProviderSource).toContain("scrollIntoView({ behavior: 'smooth', block: 'start' })");
    expect(walkthroughProviderSource).not.toContain("block: 'nearest'");
    expect(walkthroughProviderSource.split('requestAnimationFrame(').length - 1).toBeGreaterThanOrEqual(2);

    expect(adminPageSource).toContain('scroll-mt-36');
    expect(adminPageSource).toContain('sm:scroll-mt-28');
    expect(adminPageSource).toContain('pb-52 sm:pb-24 print:pb-0');

    expect(evaluationsPageSource).toContain('scroll-mt-36');
    expect(evaluationsPageSource).toContain('sm:scroll-mt-28');
    expect(evaluationsPageSource).toContain('pb-52 sm:pb-24 print:pb-0');
  });
});
