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

function consensusClass(level: ConsensusLevelDto | null): string {
  switch (level) {
    case 'HIGH':
      return 'fill-brand-success';
    case 'MODERATE':
      return 'fill-brand-warning';
    case 'POLARIZED':
      return 'fill-brand-danger';
    case null:
      return 'fill-brand-muted';
  }
}

function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

/**
 * Pure SVG diverging horizontal bar chart displaying competency gaps (Delta vs Org)
 * and consensus dispersion (sigma). Zero inline styles (strict CSP).
 */
export function GapBarChart({ competencies }: GapBarChartProps) {
  const rowHeight = 46;
  const topPad = 20;
  const bottomPad = 24;
  const labelX = 6;
  const zeroX = 305;
  const halfTrackWidth = 105;
  const sigmaX = zeroX + halfTrackWidth + 52;
  const svgWidth = 590;
  const svgHeight = topPad + Math.max(1, competencies.length) * rowHeight + bottomPad;

  const absDeltas = competencies
    .map((c) => (c.delta !== null ? Math.abs(c.delta) : 0))
    .filter((v) => Number.isFinite(v));
  const maxAbsDelta = Math.max(1.5, Math.ceil(Math.max(...absDeltas, 0) * 2) / 2);

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${String(svgWidth)} ${String(svgHeight)}`}
        role="img"
        aria-label={es.admin.reports.gapChartTitle}
        className="h-auto w-full min-w-[460px]"
      >
        {/* Axis Headers */}
        <text
          x={zeroX - halfTrackWidth}
          y={13}
          textAnchor="start"
          fontSize={10}
          className="fill-brand-muted font-medium"
        >
          {`-${maxAbsDelta.toFixed(1)}`}
        </text>
        <text x={zeroX} y={13} textAnchor="middle" fontSize={10} className="fill-brand-muted font-semibold">
          0.0 (Org)
        </text>
        <text
          x={zeroX + halfTrackWidth}
          y={13}
          textAnchor="end"
          fontSize={10}
          className="fill-brand-muted font-medium"
        >
          {`+${maxAbsDelta.toFixed(1)}`}
        </text>
        <text x={sigmaX} y={13} fontSize={10} className="fill-brand-muted font-medium">
          Consenso (σ)
        </text>

        {/* Zero Center Line */}
        <line
          x1={zeroX}
          y1={topPad}
          x2={zeroX}
          y2={svgHeight - bottomPad}
          className="stroke-brand-border"
          strokeWidth={1.5}
        />

        {/* Diverging Rows */}
        {competencies.map((comp, idx) => {
          const y = topPad + idx * rowHeight;
          const barY = y + 12;
          const barH = 18;
          const delta = comp.delta ?? 0;
          const clampedRatio = Math.min(1, Math.abs(delta) / maxAbsDelta);
          const barW = comp.delta !== null ? Math.max(3, clampedRatio * halfTrackWidth) : 0;
          const isPositive = delta >= 0;
          const barX = isPositive ? zeroX : zeroX - barW;
          const barFill = isPositive
            ? 'fill-brand-success'
            : delta <= -0.75
              ? 'fill-brand-danger'
              : 'fill-brand-warning';

          const deltaLabel =
            comp.delta !== null ? `${comp.delta >= 0 ? '+' : ''}${comp.delta.toFixed(2)}` : '—';

          return (
            <g key={comp.competencyId}>
              <title>
                {comp.name}: Δ {deltaLabel}
                {comp.stdDev !== null ? ` · σ ${comp.stdDev.toFixed(2)}` : ''}
              </title>

              <text x={labelX} y={y + 25} fontSize={11.5} className="fill-brand-ink font-medium">
                {truncate(comp.name, 26)}
              </text>

              {/* Background subtle track */}
              <rect
                x={zeroX - halfTrackWidth}
                y={barY}
                width={halfTrackWidth * 2}
                height={barH}
                rx={5}
                className="fill-brand-progress-track"
                fillOpacity={0.35}
              />

              {/* Diverging bar */}
              {comp.delta !== null && (
                <rect x={barX} y={barY} width={barW} height={barH} rx={4} className={barFill} />
              )}

              {/* Delta value */}
              <text
                x={zeroX + halfTrackWidth + 8}
                y={y + 25}
                fontSize={11}
                className="fill-brand-ink font-semibold"
              >
                {deltaLabel}
              </text>

              {/* Consensus + Sigma */}
              <text
                x={sigmaX}
                y={y + 25}
                fontSize={10.5}
                className={`${consensusClass(comp.consensusLevel)} font-medium`}
              >
                {comp.stdDev !== null
                  ? `σ ${comp.stdDev.toFixed(2)} · ${consensusLabel(comp.consensusLevel)}`
                  : es.admin.reports.noDataDash}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
