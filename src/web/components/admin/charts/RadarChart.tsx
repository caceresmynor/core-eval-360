import type { AssignmentRelationship } from '../../../../shared/types';
import { es } from '../../../i18n/es';
import type { IndividualCompetencyMetricDto } from '../../../lib/api-types';

interface RadarChartProps {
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

function normalizeRadius(
  value: number | null,
  scaleMin: number,
  scaleMax: number,
  maxRadius: number,
): number {
  if (value === null) return 0;
  const span = Math.max(1, scaleMax - scaleMin);
  // Keep scaleMin at 15% inner radius so low values remain visible inside the radar
  const clamped = Math.max(scaleMin, Math.min(scaleMax, value));
  const normalized = (clamped - scaleMin) / span;
  return maxRadius * (0.15 + normalized * 0.85);
}

function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleRad: number,
): { x: number; y: number } {
  return {
    x: cx + radius * Math.cos(angleRad),
    y: cy + radius * Math.sin(angleRad),
  };
}

/**
 * Pure SVG fallback grouped bar chart when there are fewer than 3 competencies.
 */
function GroupedBarFallback({ competencies, scaleMin, scaleMax, overlayRelation }: RadarChartProps) {
  const rowHeight = overlayRelation ? 68 : 54;
  const topPad = 14;
  const bottomPad = 28;
  const barStartX = 185;
  const barMaxWidth = 320;
  const svgWidth = 580;
  const svgHeight = topPad + Math.max(1, competencies.length) * rowHeight + bottomPad;
  const span = Math.max(1, scaleMax - scaleMin);

  return (
    <div className="space-y-2">
      <p className="text-brand-muted text-xs">{es.admin.reports.radarFallbackNote}</p>
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${String(svgWidth)} ${String(svgHeight)}`}
          role="img"
          aria-label={es.admin.reports.radarTitle}
          className="h-auto w-full min-w-[400px]"
        >
          {competencies.map((comp, idx) => {
            const y = topPad + idx * rowHeight;
            const primaryScore = comp.weightedMean ?? comp.mean;
            const evalWidth =
              primaryScore !== null ? Math.max(4, ((primaryScore - scaleMin) / span) * barMaxWidth) : 0;
            const orgWidth =
              comp.orgMean !== null ? Math.max(4, ((comp.orgMean - scaleMin) / span) * barMaxWidth) : 0;
            const relScore = overlayRelation
              ? (comp.byRelation.find((r) => r.relation === overlayRelation)?.mean ?? null)
              : null;
            const relWidth =
              relScore !== null ? Math.max(4, ((relScore - scaleMin) / span) * barMaxWidth) : 0;

            return (
              <g key={comp.competencyId}>
                <text x={8} y={y + 20} fontSize={12} className="fill-brand-ink font-medium">
                  {comp.name.length > 24 ? `${comp.name.slice(0, 23)}…` : comp.name}
                </text>

                {/* Evaluatee bar */}
                <rect
                  x={barStartX}
                  y={y + 6}
                  width={evalWidth}
                  height={12}
                  rx={4}
                  className="fill-brand-primary"
                />
                <text
                  x={barStartX + evalWidth + 8}
                  y={y + 16}
                  fontSize={11}
                  className="fill-brand-ink font-semibold"
                >
                  {primaryScore !== null ? primaryScore.toFixed(2) : es.admin.reports.noDataDash}
                </text>

                {/* Organization benchmark bar */}
                <rect
                  x={barStartX}
                  y={y + 22}
                  width={orgWidth}
                  height={10}
                  rx={4}
                  className="fill-brand-muted"
                  fillOpacity={0.55}
                />
                <text x={barStartX + orgWidth + 8} y={y + 31} fontSize={10} className="fill-brand-muted">
                  {comp.orgMean !== null
                    ? `${es.admin.reports.radarLegendOrg}: ${comp.orgMean.toFixed(2)}`
                    : ''}
                </text>

                {/* Optional perspective overlay bar */}
                {overlayRelation && relScore !== null && (
                  <>
                    <rect
                      x={barStartX}
                      y={y + 36}
                      width={relWidth}
                      height={10}
                      rx={4}
                      className={
                        overlayRelation === 'SELF' ? 'fill-sky-500 dark:fill-sky-400' : 'fill-brand-success'
                      }
                    />
                    <text
                      x={barStartX + relWidth + 8}
                      y={y + 45}
                      fontSize={10}
                      className={
                        overlayRelation === 'SELF'
                          ? 'fill-sky-600 font-medium dark:fill-sky-400'
                          : 'fill-brand-success font-medium'
                      }
                    >
                      {`${relationLabel(overlayRelation)}: ${relScore.toFixed(2)}`}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/**
 * Pure SVG 360° Radar Chart (evaluatee vs. organizational benchmark + optional perspective layer).
 * Automatically falls back to an SVG grouped bar chart when there are fewer than 3 competencies.
 */
export function RadarChart({ competencies, scaleMin, scaleMax, overlayRelation }: RadarChartProps) {
  if (competencies.length < 3) {
    return (
      <GroupedBarFallback
        competencies={competencies}
        scaleMin={scaleMin}
        scaleMax={scaleMax}
        overlayRelation={overlayRelation}
      />
    );
  }

  const width = 480;
  const height = 360;
  const cx = 240;
  const cy = 182;
  const maxRadius = 116;
  const count = competencies.length;
  const angleStep = (Math.PI * 2) / count;
  const startAngle = -Math.PI / 2; // Top vertex

  const ringSteps = [0.25, 0.5, 0.75, 1.0];

  const evaluateePoints: { x: number; y: number; value: number | null; name: string }[] = [];
  const orgPoints: { x: number; y: number; value: number | null }[] = [];
  const overlayPoints: { x: number; y: number; value: number | null }[] = [];

  for (let i = 0; i < count; i += 1) {
    const comp = competencies.at(i);
    if (!comp) continue;
    const angle = startAngle + i * angleStep;

    const primaryScore = comp.weightedMean ?? comp.mean;
    const evalPt = polarToCartesian(
      cx,
      cy,
      normalizeRadius(primaryScore, scaleMin, scaleMax, maxRadius),
      angle,
    );
    evaluateePoints.push({ ...evalPt, value: primaryScore, name: comp.name });

    const orgPt = polarToCartesian(
      cx,
      cy,
      normalizeRadius(comp.orgMean, scaleMin, scaleMax, maxRadius),
      angle,
    );
    orgPoints.push({ ...orgPt, value: comp.orgMean });

    if (overlayRelation) {
      const relScore = comp.byRelation.find((r) => r.relation === overlayRelation)?.mean ?? null;
      const relPt = polarToCartesian(cx, cy, normalizeRadius(relScore, scaleMin, scaleMax, maxRadius), angle);
      overlayPoints.push({ ...relPt, value: relScore });
    }
  }

  const hasEvalPolygon = evaluateePoints.some((p) => p.value !== null);
  const hasOrgPolygon = orgPoints.some((p) => p.value !== null);
  const hasOverlayPolygon =
    overlayRelation !== null && overlayPoints.filter((p) => p.value !== null).length >= 3;
  const isSelfOverlay = overlayRelation === 'SELF';

  const toPointsAttr = (pts: readonly { x: number; y: number }[]) =>
    pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="space-y-3">
      <svg
        viewBox={`0 0 ${String(width)} ${String(height)}`}
        role="img"
        aria-label={es.admin.reports.radarTitle}
        className="mx-auto h-auto w-full max-w-[460px]"
      >
        {/* Concentric Grid Polygons */}
        {ringSteps.map((step) => {
          const r = maxRadius * step;
          const ringPts: { x: number; y: number }[] = [];
          for (let i = 0; i < count; i += 1) {
            ringPts.push(polarToCartesian(cx, cy, r, startAngle + i * angleStep));
          }
          const scaleValue = scaleMin + (scaleMax - scaleMin) * ((step - 0.15) / 0.85);
          const displayTick = step === 1 ? scaleMax : Math.max(scaleMin, Math.round(scaleValue * 10) / 10);

          return (
            <g key={step}>
              <polygon
                points={toPointsAttr(ringPts)}
                fill="none"
                className="stroke-brand-border"
                strokeWidth={step === 1 ? 1.25 : 0.9}
              />
              <text x={cx + 5} y={cy - r + 4} fontSize={9.5} className="fill-brand-muted">
                {displayTick.toFixed(step === 1 ? 0 : 1)}
              </text>
            </g>
          );
        })}

        {/* Radial Axes & Vertex Labels */}
        {competencies.map((comp, i) => {
          const angle = startAngle + i * angleStep;
          const outer = polarToCartesian(cx, cy, maxRadius, angle);
          const labelPos = polarToCartesian(cx, cy, maxRadius + 24, angle);
          const cos = Math.cos(angle);
          const textAnchor = Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end';
          const lines = splitLabelLines(comp.name, 17);

          return (
            <g key={comp.competencyId}>
              <line
                x1={cx}
                y1={cy}
                x2={outer.x}
                y2={outer.y}
                className="stroke-brand-border"
                strokeWidth={0.9}
              />
              <text
                x={labelPos.x}
                y={labelPos.y - (lines.length > 1 ? 5 : 0)}
                textAnchor={textAnchor}
                fontSize={11}
                className="fill-brand-ink font-medium"
              >
                {lines.map((line, lineIdx) => (
                  <tspan key={lineIdx} x={labelPos.x} dy={lineIdx === 0 ? 0 : 13}>
                    {line}
                  </tspan>
                ))}
              </text>
            </g>
          );
        })}

        {/* Organization Benchmark Polygon (dashed) */}
        {hasOrgPolygon && (
          <polygon
            points={toPointsAttr(orgPoints)}
            className="fill-brand-muted stroke-brand-muted"
            fillOpacity={0.1}
            strokeWidth={1.75}
            strokeDasharray="5 4"
          />
        )}

        {/* Evaluatee Polygon (solid brand primary) */}
        {hasEvalPolygon && (
          <>
            <polygon
              points={toPointsAttr(evaluateePoints)}
              className="fill-brand-primary stroke-brand-primary"
              fillOpacity={0.22}
              strokeWidth={2.5}
            />
            {evaluateePoints.map((pt, idx) =>
              pt.value !== null ? (
                <circle
                  key={idx}
                  cx={pt.x}
                  cy={pt.y}
                  r={4}
                  className="fill-brand-primary stroke-brand-surface"
                  strokeWidth={1.5}
                >
                  <title>{`${pt.name}: ${pt.value.toFixed(2)}`}</title>
                </circle>
              ) : null,
            )}
          </>
        )}

        {/* Optional Perspective Overlay Polygon */}
        {hasOverlayPolygon && (
          <>
            <polygon
              points={toPointsAttr(overlayPoints)}
              className={
                isSelfOverlay
                  ? 'fill-sky-500 stroke-sky-500 dark:fill-sky-400 dark:stroke-sky-400'
                  : 'fill-brand-success stroke-brand-success'
              }
              fillOpacity={0.12}
              strokeWidth={2}
              strokeDasharray="3 3"
            />
            {overlayPoints.map((pt, idx) =>
              pt.value !== null ? (
                <circle
                  key={idx}
                  cx={pt.x}
                  cy={pt.y}
                  r={3.2}
                  className={
                    isSelfOverlay
                      ? 'stroke-brand-surface fill-sky-500 dark:fill-sky-400'
                      : 'fill-brand-success stroke-brand-surface'
                  }
                  strokeWidth={1.2}
                >
                  <title>{`${relationLabel(overlayRelation)}: ${pt.value.toFixed(2)}`}</title>
                </circle>
              ) : null,
            )}
          </>
        )}
      </svg>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-center gap-4 text-xs">
        <span className="text-brand-ink inline-flex items-center gap-1.5 font-medium">
          <span className="bg-brand-primary inline-block h-2.5 w-5 rounded-xs" />
          {es.admin.reports.radarLegendEvaluatee}
        </span>
        <span className="text-brand-muted inline-flex items-center gap-1.5 font-medium">
          <span className="border-brand-muted inline-block h-0 w-5 border-t-2 border-dashed" />
          {es.admin.reports.radarLegendOrg}
        </span>
        {hasOverlayPolygon && (
          <span
            className={`inline-flex items-center gap-1.5 font-medium ${
              isSelfOverlay ? 'text-sky-600 dark:text-sky-400' : 'text-brand-success'
            }`}
          >
            <span
              className={`inline-block h-0 w-5 border-t-2 border-dotted ${
                isSelfOverlay ? 'border-sky-500 dark:border-sky-400' : 'border-brand-success'
              }`}
            />
            {relationLabel(overlayRelation)}
          </span>
        )}
      </div>
    </div>
  );
}
