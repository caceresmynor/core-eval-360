import { createContext, useContext } from 'react';

import type { TourId, TourPersistenceStatus, WalkthroughStep } from '../components/help/walkthrough-steps';

export interface WalkthroughContextValue {
  readonly activeTour: TourId | null;
  readonly stepIndex: number;
  readonly steps: readonly WalkthroughStep[];
  readonly currentStep: WalkthroughStep | null;
  readonly adminStatus: TourPersistenceStatus;
  readonly evaluatorStatus: TourPersistenceStatus;
  readonly isGuideOpen: boolean;
  readonly start: (tourId: TourId) => void;
  readonly next: () => void;
  readonly prev: () => void;
  readonly close: (markCompleted?: boolean) => void;
  readonly dismissWelcome: (tourId: TourId) => void;
  readonly reset: () => void;
  readonly openGuide: () => void;
  readonly closeGuide: () => void;
}

export const WalkthroughContext = createContext<WalkthroughContextValue | null>(null);

export function useWalkthrough(): WalkthroughContextValue {
  const ctx = useContext(WalkthroughContext);
  if (!ctx) {
    throw new Error('useWalkthrough must be used within a WalkthroughProvider');
  }
  return ctx;
}
