import type { AssignmentRelationship } from '../../../../shared/types';
import { es } from '../../../i18n/es';
import type { IndividualCompetencyMetricDto, PerformanceBandDto } from '../../../lib/api-types';
import { computePolarSectors, polarToCartesian } from './polar-geometry';

interface PolarAreaChartProps {
  readonly competencies: readonly IndividualCompetencyMetricDto[];
  readonly scaleMin: number;
  readonly scaleMax: number;
  readonly overlayRelation: AssignmentRelationship | null;
}

function relationLabel(relation: AssignmentRelationship): string {
  switch (relation) {
    case 'SELF':
      return es.relationships.SELF;
    case 'MANAGER':
      return es.relationships.MANAGER;
    case 'PEER':
      return es.relationships.PEER;
    case 'DIRECT_REPORT':
      return es.relationships.DIRECT_REPORT;
    case 'OTHER':
      return es.relationships.OTHER;
  }
}

function bandClasses(band: PerformanceBandDto | null): string {
  switch (band) {
    case 'OUTSTANDING':
      return 'fill-brand-success stroke-brand-success';
    case 'SOLID':
      return 'fill-brand-primary stroke-brand-primary';
    case 'DEVELOPING':
      return 'fill-brand-warning stroke-brand-warning';
    case 'PRIORITY':
      return 'fill-brand-danger stroke-brand-danger';
    case null:
      return 'fill-brand-muted stroke-brand-muted';
  }
}

function bandLegendDotClass(band: PerformanceBandDto): string {
  switch (band) {
    case 'OUTSTANDING':
      return 'bg-brand-success';
    case 'SOLID':
      return 'bg-brand-primary';
    case 'DEVELOPING':
      return 'bg-brand-warning';
    case 'PRIORITY':
      return 'bg-brand-danger';
  }
}

function bandLabel(band: PerformanceBandDto): string {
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

function splitLabelLines(label: string, maxCharsPerLine = 18): readonly string[] {
  const words = label.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (current.length === 0) {
      current = word;
    } else if (current.length + 1 + word.length <= maxCharsPerLine) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current.length > 0) lines.push(current);
  return lines.slice(0, 3);
}

/**
 * Pure SVG Nightingale Rose / Polar Area Chart ("Rueda de Competencias").
 * Zero external chart libraries and zero inline styles (strict CSP).
 */
export function PolarAreaChart({ competencies, scaleMin, scaleMax, overlayRelation }: PolarAreaChartProps) {
  const width = 520;
  const height = 380;
  const cx = 260;
  const cy = 190;
  const maxRadius = 118;

  const sectors = computePolarSectors(competencies, scaleMin, scaleMax, overlayRelation, cx, cy, maxRadius);
  const ringSteps = [0.25, 0.5, 0.75, 1.0];
  const hasOverlay = overlayRelation !== null && sectors.some((s) => s.overlayArcData !== null);

  return (
    <div className="space-y-3">
      <svg
        viewBox={`0 0 ${String(width)} ${String(height)}`}
        role="img"
        aria-label={es.admin.reports.radarTitle}
        className="mx-auto h-auto w-full max-w-[490px]"
      >
        {/* Concentric reference rings */}
        {ringSteps.map((step) => {
          const r = maxRadius * step;
          const scaleValue = scaleMin + (scaleMax - scaleMin) * ((step - 0.18) / 0.82);
          const displayTick = step === 1 ? scaleMax : Math.max(scaleMin, Math.round(scaleValue * 10) / 10);
          return (
            <g key={step}>
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                className="stroke-brand-border"
                strokeWidth={step === 1 ? 1.2 : 0.8}
                strokeDasharray={step === 1 ? undefined : '2 3'}
              />
              <text x={cx + 4} y={cy - r + 10} fontSize={9} className="fill-brand-muted">
                {displayTick.toFixed(step === 1 ? 0 : 1)}
              </text>
            </g>
          );
        })}

        {/* Equal Polar Sectors (radius proportional to evaluatee score, colored by performance band) */}
        {sectors.map((sector) => {
          const labelPos = polarToCartesian(cx, cy, maxRadius + 24, sector.midAngle);
          const cos = Math.cos(sector.midAngle);
          const textAnchor = Math.abs(cos) < 0.22 ? 'middle' : cos > 0 ? 'start' : 'end';
          const lines = splitLabelLines(sector.name, 18);

          const scoreRadius =
            sector.radius > 0 ? Math.max(30, sector.radius * 0.65) : Math.round(maxRadius * 0.35);
          const scorePos = polarToCartesian(cx, cy, scoreRadius, sector.midAngle);

          return (
            <g key={sector.competencyId} data-polar-sector={sector.competencyId}>
              <title>
                {`${sector.name}: ${sector.mean !== null ? sector.mean.toFixed(2) : es.admin.reports.noDataDash}${sector.orgMean !== null ? ` · Org: ${sector.orgMean.toFixed(2)}` : ''}`}
              </title>

              {/* Wedge */}
              {sector.pathData.length > 0 && (
                <path
                  d={sector.pathData}
                  className={bandClasses(sector.band)}
                  fillOpacity={0.34}
                  strokeWidth={2}
                />
              )}

              {/* Dashed Organizational Benchmark Arc */}
              {sector.orgArcData !== null && (
                <path
                  d={sector.orgArcData}
                  fill="none"
                  className="stroke-brand-ink"
                  strokeWidth={2}
                  strokeDasharray="4 3"
                  strokeOpacity={0.7}
                />
              )}

              {/* Optional Perspective Overlay Arc */}
              {sector.overlayArcData !== null && (
                <path
                  d={sector.overlayArcData}
                  fill="none"
                  className={
                    overlayRelation === 'SELF'
                      ? 'stroke-sky-500 dark:stroke-sky-400'
                      : 'stroke-brand-accent-text'
                  }
                  strokeWidth={2.5}
                  strokeDasharray="2 2"
                />
              )}

              {/* Numeric score inside sector */}
              <text
                x={scorePos.x}
                y={scorePos.y + 4}
                textAnchor="middle"
                fontSize={11}
                className="fill-brand-ink font-bold"
              >
                {sector.mean !== null ? sector.mean.toFixed(1) : es.admin.reports.noDataDash}
              </text>

              {/* Competency label outside outer radius */}
              <text
                x={labelPos.x}
                y={labelPos.y - (lines.length > 1 ? 5 : 0)}
                textAnchor={textAnchor}
                fontSize={10.5}
                className="fill-brand-ink font-medium"
              >
                {lines.map((line, lineIdx) => (
                  <tspan key={lineIdx} x={labelPos.x} dy={lineIdx === 0 ? 0 : 12}>
                    {line}
                  </tspan>
                ))}
              </text>
            </g>
          );
        })}

        {/* Center anchor dot */}
        <circle cx={cx} cy={cy} r={3} className="fill-brand-surface stroke-brand-border" strokeWidth={1.5} />
      </svg>

      {/* Legend: semantic bands + benchmark dashed arc */}
      <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1.5 text-[11px]">
        {(['OUTSTANDING', 'SOLID', 'DEVELOPING', 'PRIORITY'] as const).map((band) => (
          <span key={band} className="text-brand-muted inline-flex items-center gap-1.5 font-medium">
            <span className={`inline-block size-2.5 rounded-full ${bandLegendDotClass(band)}`} />
            {bandLabel(band)}
          </span>
        ))}
        <span className="text-brand-ink inline-flex items-center gap-1.5 font-medium">
          <span className="border-brand-ink inline-block h-0 w-4 border-t-2 border-dashed" />
          {es.admin.reports.polarLegendOrg}
        </span>
        {hasOverlay && (
          <span
            className={`inline-flex items-center gap-1.5 font-medium ${
              overlayRelation === 'SELF' ? 'text-sky-600 dark:text-sky-400' : 'text-brand-accent-text'
            }`}
          >
            <span
              className={`inline-block h-0 w-4 border-t-2 border-dotted ${
                overlayRelation === 'SELF' ? 'border-sky-500 dark:border-sky-400' : 'border-brand-accent-text'
              }`}
            />
            {relationLabel(overlayRelation)}
          </span>
        )}
      </div>
    </div>
  );
}
