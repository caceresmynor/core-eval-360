import { es } from '../../../i18n/es';
import type { ConsensusLevelDto, IndividualCompetencyMetricDto } from '../../../lib/api-types';

interface GapBarChartProps {
  readonly competencies: readonly IndividualCompetencyMetricDto[];
}

function consensusLabel(level: ConsensusLevelDto | null): string {
  if (!level) return es.admin.reports.noDataDash;
  switch (level) {
    case 'HIGH':
      return es.admin.reports.consensusLabels.HIGH;
    case 'MODERATE':
      return es.admin.reports.consensusLabels.MODERATE;
    case 'POLARIZED':
      return es.admin.reports.consensusLabels.POLARIZED;
  }
}

function consensusPillClasses(level: ConsensusLevelDto | null): string {
  switch (level) {
    case 'HIGH':
      return 'border-brand-success/30 bg-brand-success-bg text-brand-success';
    case 'MODERATE':
      return 'border-brand-warning/30 bg-brand-warning-bg text-brand-warning';
    case 'POLARIZED':
      return 'border-brand-danger/30 bg-brand-danger-bg text-brand-danger';
    case null:
      return 'border-brand-border bg-brand-background text-brand-muted';
  }
}

function deltaTextClasses(delta: number | null): string {
  if (delta === null) return 'text-brand-muted';
  if (delta > 0) return 'text-brand-success';
  if (delta <= -0.75) return 'text-brand-danger';
  if (delta < 0) return 'text-brand-warning';
  return 'text-brand-ink';
}

function deltaBarFillClass(delta: number): string {
  if (delta >= 0) return 'fill-brand-success';
  if (delta <= -0.75) return 'fill-brand-danger';
  return 'fill-brand-warning';
}

/**
 * 100% fluid, responsive diverging gap bar chart displaying competency gaps (Delta vs Org)
 * and consensus dispersion (sigma). Zero horizontal scroll, zero clipping in mobile or PDF,
 * and zero inline styles (strict CSP).
 */
export function GapBarChart({ competencies }: GapBarChartProps) {
  const absDeltas = competencies
    .map((c) => (c.delta !== null ? Math.abs(c.delta) : 0))
    .filter((v) => Number.isFinite(v));
  const maxAbsDelta = Math.max(1.5, Math.ceil(Math.max(...absDeltas, 0) * 2) / 2);

  return (
    <div role="img" aria-label={es.admin.reports.gapChartTitle} className="w-full space-y-3.5">
      {competencies.map((comp) => {
        const delta = comp.delta ?? 0;
        const clampedRatio = Math.min(1, Math.abs(delta) / maxAbsDelta);
        const barWidth = comp.delta !== null ? Math.max(2, clampedRatio * 50) : 0;
        const isPositive = delta >= 0;
        const barX = isPositive ? 50 : 50 - barWidth;
        const deltaLabel =
          comp.delta !== null ? `${comp.delta >= 0 ? '+' : ''}${comp.delta.toFixed(2)}` : '—';
        const sigmaText =
          comp.stdDev !== null
            ? `σ ${comp.stdDev.toFixed(2)} · ${consensusLabel(comp.consensusLevel)}`
            : es.admin.reports.noDataDash;

        return (
          <div key={comp.competencyId} className="print-avoid-break space-y-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className="text-brand-ink text-xs font-semibold sm:text-sm">{comp.name}</span>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className={`font-bold tabular-nums ${deltaTextClasses(comp.delta)}`}>
                  {`Δ ${deltaLabel}`}
                </span>
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${consensusPillClasses(comp.consensusLevel)}`}
                >
                  {sigmaText}
                </span>
              </div>
            </div>

            <svg
              viewBox="0 0 100 10"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="block h-2.5 w-full overflow-hidden rounded-full"
            >
              <title>{`${comp.name}: Δ ${deltaLabel} (${sigmaText})`}</title>
              <rect
                x={0}
                y={0}
                width={100}
                height={10}
                rx={5}
                className="fill-brand-progress-track"
                fillOpacity={0.45}
              />
              {comp.delta !== null && (
                <rect
                  x={barX}
                  y={0}
                  width={barWidth}
                  height={10}
                  rx={3}
                  className={deltaBarFillClass(delta)}
                />
              )}
              <line x1={50} y1={0} x2={50} y2={10} className="stroke-brand-muted" strokeWidth={0.8} />
            </svg>
          </div>
        );
      })}

      {/* Clean aligned footer scale */}
      <div
        aria-hidden="true"
        className="border-brand-border text-brand-muted flex items-center justify-between border-t pt-2 text-[11px] font-medium tabular-nums"
      >
        <span>{`-${maxAbsDelta.toFixed(1)}`}</span>
        <span className="text-brand-ink font-semibold">0.0 (Org)</span>
        <span>{`+${maxAbsDelta.toFixed(1)}`}</span>
      </div>
    </div>
  );
}
