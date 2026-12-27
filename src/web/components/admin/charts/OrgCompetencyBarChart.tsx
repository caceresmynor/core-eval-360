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

function truncateLabel(text: string, maxChars: number): string {
  return text.length <= maxChars ? text : `${text.slice(0, maxChars - 1).trimEnd()}…`;
}

/**
 * Pure SVG horizontal bar chart for organizational competency averages (zero inline styles).
 */
export function OrgCompetencyBarChart({ competencies, scaleMin, scaleMax }: OrgCompetencyBarChartProps) {
  const rowHeight = 46;
  const topPad = 14;
  const bottomPad = 28;
  const labelX = 8;
  const barStartX = 210;
  const barMaxWidth = 310;
  const valueX = barStartX + barMaxWidth + 12;
  const svgWidth = 640;
  const svgHeight = topPad + competencies.length * rowHeight + bottomPad;

  const span = Math.max(1, scaleMax - scaleMin);
  const ticks: number[] = [];
  for (let v = scaleMin; v <= scaleMax; v += 1) {
    ticks.push(v);
  }

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${String(svgWidth)} ${String(svgHeight)}`}
        role="img"
        aria-label={es.admin.reports.orgChartTitle}
        className="h-auto w-full min-w-[460px]"
      >
        {/* Vertical Grid Lines & Scale Axis */}
        {ticks.map((tick) => {
          const x = barStartX + ((tick - scaleMin) / span) * barMaxWidth;
          return (
            <g key={tick}>
              <line
                x1={x}
                y1={topPad}
                x2={x}
                y2={svgHeight - bottomPad}
                className="stroke-brand-border"
                strokeWidth={1}
                strokeDasharray={tick === scaleMin ? undefined : '3 3'}
              />
              <text
                x={x}
                y={svgHeight - 8}
                textAnchor="middle"
                fontSize={11}
                className="fill-brand-muted font-medium"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Competency Bars */}
        {competencies.map((comp, idx) => {
          const y = topPad + idx * rowHeight;
          const barY = y + 11;
          const barHeight = 20;
          const clampedMean = comp.mean !== null ? Math.max(scaleMin, Math.min(scaleMax, comp.mean)) : null;
          const barWidth =
            clampedMean !== null ? Math.max(4, ((clampedMean - scaleMin) / span) * barMaxWidth) : 0;

          return (
            <g key={comp.competencyId}>
              <title>
                {comp.name}: {comp.mean !== null ? comp.mean.toFixed(2) : es.admin.reports.noDataDash}
                {comp.stdDev !== null ? ` (σ ${comp.stdDev.toFixed(2)})` : ''}
              </title>

              <text x={labelX} y={y + 25} fontSize={12} className="fill-brand-ink font-medium">
                {truncateLabel(comp.name, 28)}
              </text>

              {/* Track */}
              <rect
                x={barStartX}
                y={barY}
                width={barMaxWidth}
                height={barHeight}
                rx={6}
                className="fill-brand-progress-track"
                fillOpacity={0.55}
              />

              {/* Value bar */}
              {barWidth > 0 && (
                <rect
                  x={barStartX}
                  y={barY}
                  width={barWidth}
                  height={barHeight}
                  rx={6}
                  className={bandFillClass(comp.band)}
                />
              )}

              {/* Value + Sigma label */}
              <text x={valueX} y={y + 25} fontSize={12} className="fill-brand-ink font-semibold">
                {comp.mean !== null ? comp.mean.toFixed(2) : es.admin.reports.noDataDash}
                {comp.stdDev !== null ? ` · σ ${comp.stdDev.toFixed(2)}` : ''}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
