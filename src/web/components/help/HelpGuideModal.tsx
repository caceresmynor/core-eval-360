import {
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardList,
  FileSpreadsheet,
  FolderKanban,
  HelpCircle,
  Layers,
  LayoutGrid,
  Palette,
  Play,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useEffect, type ReactNode } from 'react';

import type { UserRole } from '../../../shared/types';
import { es } from '../../i18n/es';
import type { TourId, TourPersistenceStatus } from './walkthrough-steps';

interface HelpGuideModalProps {
  readonly isOpen: boolean;
  readonly role: UserRole;
  readonly isSuperadmin: boolean;
  readonly adminStatus: TourPersistenceStatus;
  readonly evaluatorStatus: TourPersistenceStatus;
  readonly onClose: () => void;
  readonly onStartTour: (tourId: TourId) => void;
  readonly onResetTours?: () => void;
}

function adminCardIcon(id: string): ReactNode {
  switch (id) {
    case 'consultancy':
      return <Building2 className="text-brand-primary size-4 shrink-0" />;
    case 'projects':
      return <FolderKanban className="text-brand-primary size-4 shrink-0" />;
    case 'questionnaire':
      return <Layers className="text-brand-primary size-4 shrink-0" />;
    case 'import':
      return <FileSpreadsheet className="text-brand-primary size-4 shrink-0" />;
    case 'reports':
      return <BarChart3 className="text-brand-primary size-4 shrink-0" />;
    case 'branding':
      return <Palette className="text-brand-primary size-4 shrink-0" />;
    default:
      return <HelpCircle className="text-brand-primary size-4 shrink-0" />;
  }
}

function evaluatorCardIcon(id: string): ReactNode {
  switch (id) {
    case 'assignments':
      return <ClipboardList className="text-brand-primary size-4 shrink-0" />;
    case 'dualView':
      return <LayoutGrid className="text-brand-primary size-4 shrink-0" />;
    case 'anonymity':
      return <ShieldCheck className="text-brand-primary size-4 shrink-0" />;
    default:
      return <HelpCircle className="text-brand-primary size-4 shrink-0" />;
  }
}

export function HelpGuideModal({
  isOpen,
  role,
  isSuperadmin,
  adminStatus,
  evaluatorStatus,
  onClose,
  onStartTour,
  onResetTours,
}: HelpGuideModalProps) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const canAccessAdmin = role === 'ADMIN' || role === 'MANAGER';
  const adminCards = es.help.guideCards.admin.filter((card) => {
    if (role === 'MANAGER') return card.id === 'projects';
    return !card.superadminOnly || isSuperadmin;
  });
  const evaluatorCards = es.help.guideCards.evaluator;
  const adminCompleted = adminStatus === 'completed';
  const evaluatorCompleted = evaluatorStatus === 'completed';
  const hasAnyPersistedStatus = adminStatus !== 'pending' || evaluatorStatus !== 'pending';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-guide-modal-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4 print:hidden"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="border-brand-border bg-brand-surface text-brand-text flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-2xl">
        {/* Header */}
        <div className="border-brand-border flex items-start justify-between gap-3 border-b px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="bg-brand-accent-soft text-brand-accent-text grid size-10 shrink-0 place-items-center rounded-xl">
              <HelpCircle className="size-5" />
            </div>
            <div className="min-w-0">
              <h2 id="help-guide-modal-title" className="text-base font-bold sm:text-lg">
                {es.help.guideModalTitle}
              </h2>
              <p className="text-brand-muted mt-0.5 text-xs sm:text-sm">{es.help.guideModalSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={es.help.closeModalAriaLabel}
            className="text-brand-muted hover:bg-brand-background hover:text-brand-text inline-flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4">
          {canAccessAdmin && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold">{es.help.adminSectionTitle}</h3>
                  {adminCompleted && (
                    <span className="border-brand-success/30 bg-brand-success-bg text-brand-success inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium">
                      <CheckCircle2 className="size-3" />
                      {es.help.tourCompletedBadge}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onStartTour('admin');
                  }}
                  className="bg-brand-primary text-brand-primary-contrast hover:bg-brand-primary-hover inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors"
                >
                  {adminCompleted ? <RotateCcw className="size-3.5" /> : <Play className="size-3.5" />}
                  <span>{adminCompleted ? es.help.repeatAdminTour : es.help.startAdminTour}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {adminCards.map((card) => (
                  <div
                    key={card.id}
                    className="border-brand-border bg-brand-background rounded-xl border p-3"
                  >
                    <div className="flex items-center gap-2">
                      {adminCardIcon(card.id)}
                      <p className="text-xs font-semibold">{card.title}</p>
                    </div>
                    <p className="text-brand-muted mt-1 text-xs leading-relaxed">{card.description}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold">{es.help.evaluatorSectionTitle}</h3>
                {evaluatorCompleted && (
                  <span className="border-brand-success/30 bg-brand-success-bg text-brand-success inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium">
                    <CheckCircle2 className="size-3" />
                    {es.help.tourCompletedBadge}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  onStartTour('evaluator');
                }}
                className={
                  canAccessAdmin
                    ? 'border-brand-border bg-brand-surface text-brand-text hover:border-brand-primary hover:text-brand-primary inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors'
                    : 'bg-brand-primary text-brand-primary-contrast hover:bg-brand-primary-hover inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors'
                }
              >
                {evaluatorCompleted ? <RotateCcw className="size-3.5" /> : <Play className="size-3.5" />}
                <span>{evaluatorCompleted ? es.help.repeatEvaluatorTour : es.help.startEvaluatorTour}</span>
              </button>
            </div>

            {canAccessAdmin && <p className="text-brand-muted text-[11px]">{es.help.openEvaluationsHint}</p>}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {evaluatorCards.map((card) => (
                <div key={card.id} className="border-brand-border bg-brand-background rounded-xl border p-3">
                  <div className="flex items-center gap-2">
                    {evaluatorCardIcon(card.id)}
                    <p className="text-xs font-semibold">{card.title}</p>
                  </div>
                  <p className="text-brand-muted mt-1 text-xs leading-relaxed">{card.description}</p>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="border-brand-border bg-brand-background/60 flex flex-wrap items-center justify-between gap-2 border-t px-5 py-3">
          {onResetTours && hasAnyPersistedStatus ? (
            <button
              type="button"
              onClick={onResetTours}
              className="text-brand-muted hover:text-brand-text inline-flex items-center gap-1.5 text-xs font-medium transition-colors"
            >
              <RotateCcw className="size-3.5" />
              <span>{es.help.resetTours}</span>
            </button>
          ) : (
            <p className="text-brand-muted text-xs">{es.help.keyboardHint}</p>
          )}
          <button
            type="button"
            onClick={onClose}
            className="border-brand-border bg-brand-surface text-brand-text hover:bg-brand-background inline-flex min-h-9 items-center justify-center rounded-xl border px-4 text-xs font-semibold transition-colors"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
