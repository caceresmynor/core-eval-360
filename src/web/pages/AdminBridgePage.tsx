import { ShieldCheck } from 'lucide-react';

import { es } from '../i18n/es';
import { useRouter } from '../lib/router-context';

const t = es;

export function AdminBridgePage() {
  const { navigate } = useRouter();

  return (
    <section className="border-brand-border bg-brand-surface rounded-brand mx-auto max-w-2xl border p-6 shadow-sm sm:p-8">
      <div className="flex items-center gap-3">
        <div className="bg-brand-primary/10 text-brand-primary rounded-brand grid size-11 shrink-0 place-items-center">
          <ShieldCheck className="size-6" />
        </div>
        <div>
          <span className="bg-brand-warning/15 text-brand-warning inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold">
            {t.adminBridge.badge}
          </span>
          <h1 className="mt-1 text-xl font-semibold tracking-tight">{t.adminBridge.title}</h1>
        </div>
      </div>

      <p className="text-brand-muted mt-4 text-sm leading-relaxed">{t.adminBridge.description}</p>

      <div className="mt-6">
        <button
          type="button"
          onClick={() => {
            navigate('/evaluations');
          }}
          className="bg-brand-primary text-brand-primary-contrast rounded-brand min-h-11 px-4 text-sm font-medium transition-opacity hover:opacity-90"
        >
          {t.adminBridge.backToEvaluations}
        </button>
      </div>
    </section>
  );
}
