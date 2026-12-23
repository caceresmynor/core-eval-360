import type { ReactNode } from 'react';

export type Tone = 'success' | 'warning' | 'danger' | 'neutral';

function dotClass(tone: Tone): string {
  switch (tone) {
    case 'success':
      return 'bg-brand-success';
    case 'warning':
      return 'bg-brand-warning';
    case 'danger':
      return 'bg-brand-danger';
    case 'neutral':
      return 'bg-brand-muted';
  }
}

function textClass(tone: Tone): string {
  switch (tone) {
    case 'success':
      return 'text-brand-success';
    case 'warning':
      return 'text-brand-warning';
    case 'danger':
      return 'text-brand-danger';
    case 'neutral':
      return 'text-brand-text';
  }
}

interface StatusRowProps {
  label: string;
  value: ReactNode;
  tone?: Tone;
  mono?: boolean;
}

export function StatusRow({ label, value, tone = 'neutral', mono = false }: StatusRowProps) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <dt className="text-brand-muted text-sm">{label}</dt>
      <dd
        className={`flex min-w-0 items-center gap-2 text-right text-sm font-medium ${textClass(tone)} ${
          mono ? 'font-mono text-xs break-all' : ''
        }`}
      >
        {tone !== 'neutral' && (
          <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${dotClass(tone)}`} />
        )}
        <span className="min-w-0">{value}</span>
      </dd>
    </div>
  );
}
