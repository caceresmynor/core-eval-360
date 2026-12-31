import type { UserRole } from '../../../shared/types';
import { es } from '../../i18n/es';
import type { AdminTabId } from '../../lib/admin-helpers';

export type TourId = 'admin' | 'evaluator';
export type TourPersistenceStatus = 'pending' | 'completed' | 'dismissed';

export interface WalkthroughStep {
  readonly id: string;
  readonly tourId: TourId;
  readonly targetId: string;
  readonly title: string;
  readonly description: string;
  readonly adminTab?: AdminTabId;
  readonly superadminOnly?: boolean;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const WALKTHROUGH_STORAGE_KEYS = {
  admin: 'core-eval-360:walkthrough:admin:v1',
  evaluator: 'core-eval-360:walkthrough:evaluator:v1',
} as const satisfies Record<TourId, string>;

export const TOUR_TARGET_IDS = {
  adminConsultancy: 'admin-consultancy-section',
  adminProjects: 'admin-projects-section',
  adminQuestionnaire: 'admin-questionnaire-section',
  adminImport: 'admin-import-section',
  adminReports: 'admin-reports-section',
  adminBranding: 'admin-branding-section',
  evaluatorAssignments: 'evaluator-assignments-section',
  evaluatorDualView: 'evaluator-dual-view-toggle',
  evaluatorContent: 'evaluator-content-section',
} as const;

export const TOUR_HIGHLIGHT_CLASS =
  'ring-2 ring-brand-primary ring-offset-2 ring-offset-brand-background rounded-2xl transition-shadow';

export function getTourStorageKey(tourId: TourId): string {
  switch (tourId) {
    case 'admin':
      return WALKTHROUGH_STORAGE_KEYS.admin;
    case 'evaluator':
      return WALKTHROUGH_STORAGE_KEYS.evaluator;
  }
}

export interface GetWalkthroughStepsOptions {
  readonly isSuperadmin?: boolean;
  readonly role?: UserRole;
}

export function getWalkthroughSteps(
  tourId: TourId,
  options: GetWalkthroughStepsOptions = {},
): readonly WalkthroughStep[] {
  const { isSuperadmin = false, role = 'ADMIN' } = options;

  if (tourId === 'evaluator') {
    return [
      {
        id: 'evaluator-assignments',
        tourId: 'evaluator',
        targetId: TOUR_TARGET_IDS.evaluatorAssignments,
        title: es.help.tours.evaluator.assignments.title,
        description: es.help.tours.evaluator.assignments.description,
      },
      {
        id: 'evaluator-dual-view',
        tourId: 'evaluator',
        targetId: TOUR_TARGET_IDS.evaluatorDualView,
        title: es.help.tours.evaluator.dualView.title,
        description: es.help.tours.evaluator.dualView.description,
      },
      {
        id: 'evaluator-anonymity',
        tourId: 'evaluator',
        targetId: TOUR_TARGET_IDS.evaluatorContent,
        title: es.help.tours.evaluator.anonymity.title,
        description: es.help.tours.evaluator.anonymity.description,
      },
    ];
  }

  const allAdminSteps: readonly WalkthroughStep[] = [
    {
      id: 'admin-consultancy',
      tourId: 'admin',
      targetId: TOUR_TARGET_IDS.adminConsultancy,
      title: es.help.tours.admin.consultancy.title,
      description: es.help.tours.admin.consultancy.description,
      adminTab: 'consultancy',
      superadminOnly: true,
    },
    {
      id: 'admin-projects',
      tourId: 'admin',
      targetId: TOUR_TARGET_IDS.adminProjects,
      title: es.help.tours.admin.projects.title,
      description: es.help.tours.admin.projects.description,
      adminTab: 'projects',
    },
    {
      id: 'admin-questionnaire',
      tourId: 'admin',
      targetId: TOUR_TARGET_IDS.adminQuestionnaire,
      title: es.help.tours.admin.questionnaire.title,
      description: es.help.tours.admin.questionnaire.description,
      adminTab: 'questionnaire',
    },
    {
      id: 'admin-import',
      tourId: 'admin',
      targetId: TOUR_TARGET_IDS.adminImport,
      title: es.help.tours.admin.import.title,
      description: es.help.tours.admin.import.description,
      adminTab: 'import',
    },
    {
      id: 'admin-reports',
      tourId: 'admin',
      targetId: TOUR_TARGET_IDS.adminReports,
      title: es.help.tours.admin.reports.title,
      description: es.help.tours.admin.reports.description,
      adminTab: 'reports',
    },
    {
      id: 'admin-branding',
      tourId: 'admin',
      targetId: TOUR_TARGET_IDS.adminBranding,
      title: es.help.tours.admin.branding.title,
      description: es.help.tours.admin.branding.description,
      adminTab: 'branding',
    },
  ];

  if (role === 'MANAGER') {
    return allAdminSteps.filter((step) => step.adminTab === 'projects');
  }

  return allAdminSteps.filter((step) => !step.superadminOnly || isSuperadmin);
}

function resolveDefaultStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readTourStatus(tourId: TourId, storage?: StorageLike | null): TourPersistenceStatus {
  const target = storage === undefined ? resolveDefaultStorage() : storage;
  if (!target) return 'pending';
  try {
    const raw = target.getItem(getTourStorageKey(tourId));
    if (raw === 'completed' || raw === 'dismissed') return raw;
    return 'pending';
  } catch {
    return 'pending';
  }
}

export function writeTourStatus(
  tourId: TourId,
  status: Exclude<TourPersistenceStatus, 'pending'>,
  storage?: StorageLike | null,
): boolean {
  const target = storage === undefined ? resolveDefaultStorage() : storage;
  if (!target) return false;
  try {
    target.setItem(getTourStorageKey(tourId), status);
    return true;
  } catch {
    return false;
  }
}

export function clearTourStatuses(storage?: StorageLike | null): boolean {
  const target = storage === undefined ? resolveDefaultStorage() : storage;
  if (!target) return false;
  try {
    target.removeItem(WALKTHROUGH_STORAGE_KEYS.admin);
    target.removeItem(WALKTHROUGH_STORAGE_KEYS.evaluator);
    return true;
  } catch {
    return false;
  }
}

export function isEditableElement(target: EventTarget | null): boolean {
  if (!target || typeof HTMLElement === 'undefined') return false;
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  return target.isContentEditable;
}
