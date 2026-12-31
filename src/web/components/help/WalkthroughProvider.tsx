import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { UserRole } from '../../../shared/types';
import { WalkthroughContext, type WalkthroughContextValue } from '../../hooks/useWalkthrough';
import {
  clearTourStatuses,
  getWalkthroughSteps,
  isEditableElement,
  readTourStatus,
  writeTourStatus,
  type TourId,
  type TourPersistenceStatus,
} from './walkthrough-steps';

interface WalkthroughProviderProps {
  readonly role: UserRole;
  readonly isSuperadmin: boolean;
  readonly onNavigateToTour: (tourId: TourId) => void;
  readonly children: ReactNode;
}

export function WalkthroughProvider({
  role,
  isSuperadmin,
  onNavigateToTour,
  children,
}: WalkthroughProviderProps) {
  const [activeTour, setActiveTour] = useState<TourId | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [adminStatus, setAdminStatus] = useState<TourPersistenceStatus>(() => readTourStatus('admin'));
  const [evaluatorStatus, setEvaluatorStatus] = useState<TourPersistenceStatus>(() =>
    readTourStatus('evaluator'),
  );

  const steps = useMemo(() => {
    if (!activeTour) return [];
    return getWalkthroughSteps(activeTour, { isSuperadmin, role });
  }, [activeTour, isSuperadmin, role]);

  const currentStep =
    activeTour && stepIndex >= 0 && stepIndex < steps.length ? (steps.at(stepIndex) ?? null) : null;

  const persistTourStatus = useCallback(
    (tourId: TourId, status: Exclude<TourPersistenceStatus, 'pending'>) => {
      writeTourStatus(tourId, status);
      if (tourId === 'admin') {
        setAdminStatus(status);
      } else {
        setEvaluatorStatus(status);
      }
    },
    [],
  );

  const start = useCallback(
    (tourId: TourId) => {
      const targetSteps = getWalkthroughSteps(tourId, { isSuperadmin, role });
      if (targetSteps.length === 0) return;
      setIsGuideOpen(false);
      setStepIndex(0);
      setActiveTour(tourId);
      onNavigateToTour(tourId);
    },
    [isSuperadmin, onNavigateToTour, role],
  );

  const close = useCallback(
    (markCompleted = false) => {
      if (activeTour) {
        if (markCompleted) {
          persistTourStatus(activeTour, 'completed');
        } else {
          const current = activeTour === 'admin' ? adminStatus : evaluatorStatus;
          if (current === 'pending') {
            persistTourStatus(activeTour, 'dismissed');
          }
        }
      }
      setActiveTour(null);
      setStepIndex(0);
    },
    [activeTour, adminStatus, evaluatorStatus, persistTourStatus],
  );

  const next = useCallback(() => {
    if (!activeTour) return;
    if (stepIndex + 1 >= steps.length) {
      persistTourStatus(activeTour, 'completed');
      setActiveTour(null);
      setStepIndex(0);
      return;
    }
    setStepIndex((idx) => Math.min(idx + 1, Math.max(steps.length - 1, 0)));
  }, [activeTour, persistTourStatus, stepIndex, steps.length]);

  const prev = useCallback(() => {
    setStepIndex((idx) => Math.max(idx - 1, 0));
  }, []);

  const dismissWelcome = useCallback(
    (tourId: TourId) => {
      persistTourStatus(tourId, 'dismissed');
    },
    [persistTourStatus],
  );

  const reset = useCallback(() => {
    clearTourStatuses();
    setAdminStatus('pending');
    setEvaluatorStatus('pending');
  }, []);

  const openGuide = useCallback(() => {
    setIsGuideOpen(true);
  }, []);

  const closeGuide = useCallback(() => {
    setIsGuideOpen(false);
  }, []);

  // Keyboard navigation for active walkthrough (ignore editable fields)
  useEffect(() => {
    if (!activeTour) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close(false);
        return;
      }
      if (isEditableElement(event.target)) return;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        next();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        prev();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeTour, close, next, prev]);

  // Smoothly scroll highlighted target element to the top (below sticky header) after tab/view updates
  useEffect(() => {
    if (!currentStep) return undefined;
    const targetId = currentStep.targetId;
    let innerRafId: number | null = null;
    const outerRafId = window.requestAnimationFrame(() => {
      innerRafId = window.requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>(`[data-tour-id="${targetId}"]`);
        if (el && typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });
    return () => {
      window.cancelAnimationFrame(outerRafId);
      if (innerRafId !== null) {
        window.cancelAnimationFrame(innerRafId);
      }
    };
  }, [currentStep]);

  const value = useMemo<WalkthroughContextValue>(
    () => ({
      activeTour,
      stepIndex,
      steps,
      currentStep,
      adminStatus,
      evaluatorStatus,
      isGuideOpen,
      start,
      next,
      prev,
      close,
      dismissWelcome,
      reset,
      openGuide,
      closeGuide,
    }),
    [
      activeTour,
      adminStatus,
      close,
      closeGuide,
      currentStep,
      dismissWelcome,
      evaluatorStatus,
      isGuideOpen,
      next,
      openGuide,
      prev,
      reset,
      start,
      stepIndex,
      steps,
    ],
  );

  return <WalkthroughContext.Provider value={value}>{children}</WalkthroughContext.Provider>;
}
