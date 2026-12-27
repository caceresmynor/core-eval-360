import { es } from '../../../i18n/es';
import type { OrgCompetencySummaryDto, PerformanceBandDto } from '../../../lib/api-types';

interface OrgCompetencyBarChartProps {
  readonly competencies: readonly OrgCompetencySummaryDto[];
  readonly scaleMin: number;
  readonly scaleMax: number;
}

function bandFillClass(band: PerformanceBandDto | null): string {
  switch (band) {
    case 'OUTSTANDING':
      return 'fill-brand-success';
    case 'SOLID':
      return 'fill-brand-primary';
    case 'DEVELOPING':
      return 'fill-brand-warning';
    case 'PRIORITY':
      return 'fill-brand-danger';
    case null:
      return 'fill-brand-muted';
  }
}

function bandBadgeClass(band: PerformanceBandDto | null): string {
  switch (band) {
    case 'OUTSTANDING':
      return 'border-brand-success/30 bg-brand-success-bg text-brand-success';
    case 'SOLID':
      return 'border-brand-primary/30 bg-brand-accent-soft text-brand-accent-text';
    case 'DEVELOPING':
      return 'border-brand-warning/30 bg-brand-warning-bg text-brand-warning';
    case 'PRIORITY':
      return 'border-brand-danger/30 bg-brand-danger-bg text-brand-danger';
    case null:
      return 'border-brand-border bg-brand-background text-brand-muted';
  }
}

function bandLabel(band: PerformanceBandDto | null): string {
  if (!band) return es.admin.reports.noDataDash;
  switch (band) {
    case 'OUTSTANDING':
      return es.admin.reports.bandLabels.OUTSTANDING;
    case 'SOLID':
      return es.admin.reports.bandLabels.SOLID;
    case 'DEVELOPING':
      return es.admin.reports.bandLabels.DEVELOPING;
    case 'PRIORITY':
      return es.admin.reports.bandLabels.PRIORITY;
  }
}

/**
 * Fluid stacked horizontal bars for organizational competency averages.
 * Occupies 100% of container width with zero horizontal overflow on mobile or PDF print,
 * using pure SVG geometry (`viewBox="0 0 100 10"`) and zero inline styles (strict CSP).
 */
export function OrgCompetencyBarChart({ competencies, scaleMin, scaleMax }: OrgCompetencyBarChartProps) {
  const span = Math.max(1, scaleMax - scaleMin);
  const ticks: number[] = [];
  for (let v = scaleMin; v <= scaleMax; v += 1) {
    ticks.push(v);
  }

  return (
    <div role="region" aria-label={es.admin.reports.orgChartTitle} className="w-full space-y-4">
      <ul className="space-y-4">
        {competencies.map((comp) => {
          const clampedMean = comp.mean !== null ? Math.max(scaleMin, Math.min(scaleMax, comp.mean)) : null;
          const pct = clampedMean !== null ? ((clampedMean - scaleMin) / span) * 100 : 0;
          const fillWidth = clampedMean !== null ? Math.max(2, pct) : 0;

          return (
            <li key={comp.competencyId} className="print-avoid-break space-y-1.5">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
                <p className="text-brand-ink text-sm leading-snug font-medium">{comp.name}</p>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <span className="text-brand-ink text-xs font-semibold tabular-nums">
                    {comp.mean !== null ? comp.mean.toFixed(2) : es.admin.reports.noDataDash}
                    {comp.stdDev !== null ? ` · σ ${comp.stdDev.toFixed(2)}` : ''}
                  </span>
                  {comp.band !== null && (
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${bandBadgeClass(comp.band)}`}
                    >
                      {bandLabel(comp.band)}
                    </span>
                  )}
                </div>
              </div>

              <div className="bg-brand-progress-track/60 h-2.5 w-full overflow-hidden rounded-full">
                <svg
                  viewBox="0 0 100 10"
                  preserveAspectRatio="none"
                  role="img"
                  aria-label={`${comp.name}: ${comp.mean !== null ? comp.mean.toFixed(2) : es.admin.reports.noDataDash}`}
                  className="block h-full w-full"
                >
                  <title>
                    {`${comp.name}: ${comp.mean !== null ? comp.mean.toFixed(2) : es.admin.reports.noDataDash}${comp.stdDev !== null ? ` (σ ${comp.stdDev.toFixed(2)})` : ''}`}
                  </title>

                  {/* Subtle tick dividers aligned with scaleMin..scaleMax */}
                  {ticks.slice(1, -1).map((tick) => {
                    const tx = ((tick - scaleMin) / span) * 100;
                    return (
                      <line
                        key={tick}
                        x1={tx}
                        y1={0}
                        x2={tx}
                        y2={10}
                        className="stroke-brand-surface/70"
                        strokeWidth={0.4}
                      />
                    );
                  })}

                  {fillWidth > 0 && (
                    <rect x={0} y={0} width={fillWidth} height={10} className={bandFillClass(comp.band)} />
                  )}
                </svg>
              </div>
            </li>
          );
        })}
      </ul>

      {/* Scale axis footer aligned cleanly to [scaleMin, scaleMax] */}
      <div
        aria-hidden="true"
        className="border-brand-border text-brand-muted flex items-center justify-between border-t pt-2 text-[11px] font-medium tabular-nums"
      >
        {ticks.map((tick) => (
          <span key={tick}>{tick}</span>
        ))}
      </div>
    </div>
  );
}
