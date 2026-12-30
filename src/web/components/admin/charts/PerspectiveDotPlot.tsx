import type { AssignmentRelationship } from '../../../../shared/types';
import { es } from '../../../i18n/es';
import type { IndividualCompetencyMetricDto } from '../../../lib/api-types';

interface PerspectiveDotPlotProps {
  readonly competencies: readonly IndividualCompetencyMetricDto[];
  readonly scaleMin: number;
  readonly scaleMax: number;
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

function relationPillClasses(relation: AssignmentRelationship): string {
  switch (relation) {
    case 'SELF':
      return 'border-cyan-300 bg-cyan-50 text-cyan-900 dark:border-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-100';
    case 'MANAGER':
      return 'border-indigo-300 bg-indigo-50 text-indigo-900 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-100';
    case 'PEER':
      return 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100';
    case 'DIRECT_REPORT':
      return 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-100';
    case 'OTHER':
      return 'border-slate-300 bg-slate-100 text-slate-900 dark:border-slate-600 dark:bg-slate-800/80 dark:text-slate-100';
  }
}

const SVG_WIDTH = 420;
const SVG_HEIGHT = 28;
const TRACK_LEFT = 16;
const TRACK_RIGHT = 404;
const TRACK_Y = 14;

function scoreToX(value: number, scaleMin: number, scaleMax: number): number {
  const span = Math.max(1, scaleMax - scaleMin);
  const clamped = Math.max(scaleMin, Math.min(scaleMax, value));
  const ratio = (clamped - scaleMin) / span;
  return TRACK_LEFT + ratio * (TRACK_RIGHT - TRACK_LEFT);
}

function diamondPoints(cx: number, cy: number, halfSize: number): string {
  return `${cx.toFixed(1)},${(cy - halfSize).toFixed(1)} ${(cx + halfSize).toFixed(1)},${cy.toFixed(1)} ${cx.toFixed(1)},${(cy + halfSize).toFixed(1)} ${(cx - halfSize).toFixed(1)},${cy.toFixed(1)}`;
}

/**
 * Pure SVG Perspective Dot Plot ("Gráfica de Puntos por Perspectiva").
 * 100% fluid without horizontal scroll, accessible via distinct color + shape per perspective,
 * compatible with Light Mode, Dark Mode, and @media print PDF. Zero inline styles (strict CSP).
 */
export function PerspectiveDotPlot({ competencies, scaleMin, scaleMax }: PerspectiveDotPlotProps) {
  const ticks: number[] = [];
  for (let t = scaleMin; t <= scaleMax; t += 1) {
    ticks.push(t);
  }

  const presentRelations = new Set<AssignmentRelationship>();
  let hasAnyTarget = false;
  let hasAnyFavorability = false;
  for (const comp of competencies) {
    if (comp.targetScore !== undefined && comp.targetScore !== null) {
      hasAnyTarget = true;
    }
    if (comp.historicalBenchmark !== undefined && comp.historicalBenchmark !== null) {
      hasAnyFavorability = true;
    }
    for (const rel of comp.byRelation) {
      presentRelations.add(rel.relation);
    }
  }

  return (
    <div role="img" aria-label={es.admin.reports.dotPlotTitle} className="w-full space-y-4 print:space-y-2">
      <div className="space-y-3.5 print:space-y-1.5">
        {competencies.map((comp) => {
          const weightedScore = comp.weightedMean ?? comp.mean;
          const targetScore = comp.targetScore ?? null;
          const histBench = comp.historicalBenchmark ?? null;
          const allPoints: number[] = [
            ...comp.byRelation.map((r) => r.mean),
            ...(weightedScore !== null ? [weightedScore] : []),
          ];
          const minScore = allPoints.length > 0 ? Math.min(...allPoints) : null;
          const maxScore = allPoints.length > 0 ? Math.max(...allPoints) : null;
          const bandX1 = histBench ? scoreToX(histBench.favorabilityMin, scaleMin, scaleMax) : 0;
          const bandX2 = histBench ? scoreToX(histBench.favorabilityMax, scaleMin, scaleMax) : 0;

          return (
            <div key={comp.competencyId} className="print-avoid-break space-y-1.5 print:space-y-0.5">
              {/* Competency name + compact numeric perspective pills */}
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="text-brand-ink text-xs font-semibold sm:text-sm print:text-xs">
                  {comp.name}
                </span>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums print:gap-1 print:text-[10px]">
                  {comp.byRelation.map((item) => (
                    <span
                      key={item.relation}
                      data-dotplot-pill={item.relation}
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 ${relationPillClasses(item.relation)}`}
                    >
                      {`${relationLabel(item.relation)}: ${item.mean.toFixed(2)}`}
                    </span>
                  ))}
                  {weightedScore !== null && (
                    <span className="border-brand-primary/40 bg-brand-accent-soft text-brand-accent-text inline-flex items-center rounded-full border px-2 py-0.5 font-bold">
                      {`360°: ${weightedScore.toFixed(2)}`}
                    </span>
                  )}
                  {targetScore !== null && (
                    <span className="inline-flex items-center rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 font-semibold text-rose-900 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-100">
                      {`Meta: ${Number.isInteger(targetScore) ? String(targetScore) : targetScore.toFixed(1)}`}
                    </span>
                  )}
                  {histBench !== null && (
                    <span
                      data-dotplot-pill="FAVORABILITY"
                      className="inline-flex items-center rounded-full border border-violet-300 bg-violet-50 px-2 py-0.5 font-semibold text-violet-900 dark:border-violet-700 dark:bg-violet-950/60 dark:text-violet-100"
                    >
                      {es.admin.reports.dotPlotFavorabilityPill(
                        histBench.favorabilityMin,
                        histBench.favorabilityMax,
                      )}
                    </span>
                  )}
                </div>
              </div>

              {/* Pure SVG horizontal track with P25-P75 band + range connector + shape/color markers */}
              <svg
                viewBox={`0 0 ${String(SVG_WIDTH)} ${String(SVG_HEIGHT)}`}
                aria-hidden="true"
                className="block h-auto w-full print:max-h-5"
              >
                <title>
                  {`${comp.name} — ${comp.byRelation.map((r) => `${relationLabel(r.relation)} ${r.mean.toFixed(2)}`).join(' · ')}${weightedScore !== null ? ` · 360° ${weightedScore.toFixed(2)}` : ''}${targetScore !== null ? ` · ${es.admin.reports.dotPlotTargetLegend} ${targetScore.toFixed(2)}` : ''}${histBench !== null ? ` · ${es.admin.reports.dotPlotFavorabilityPill(histBench.favorabilityMin, histBench.favorabilityMax)}` : ''}`}
                </title>

                {/* Historical Favorability Zone (P25–P75) shaded horizontal band */}
                {histBench !== null && (
                  <rect
                    data-dot-favorability="true"
                    x={Math.min(bandX1, bandX2)}
                    y={4}
                    width={Math.max(4, Math.abs(bandX2 - bandX1))}
                    height={SVG_HEIGHT - 8}
                    rx={4}
                    className="fill-violet-500/20 stroke-violet-500/50 dark:fill-violet-400/25 dark:stroke-violet-400/50"
                    strokeWidth={1}
                  >
                    <title>
                      {`${es.admin.reports.dotPlotFavorabilityLegend}: ${histBench.favorabilityMin.toFixed(2)}–${histBench.favorabilityMax.toFixed(2)}`}
                    </title>
                  </rect>
                )}

                {/* Base track */}
                <line
                  x1={TRACK_LEFT}
                  y1={TRACK_Y}
                  x2={TRACK_RIGHT}
                  y2={TRACK_Y}
                  className="stroke-brand-border"
                  strokeWidth={3}
                  strokeLinecap="round"
                />

                {/* Integer scale tick marks */}
                {ticks.map((tick) => {
                  const tx = scoreToX(tick, scaleMin, scaleMax);
                  return (
                    <line
                      key={tick}
                      x1={tx}
                      y1={TRACK_Y - 5}
                      x2={tx}
                      y2={TRACK_Y + 5}
                      className="stroke-brand-border"
                      strokeWidth={1}
                    />
                  );
                })}

                {/* Expected profile reference marker ("Perfil esperado") */}
                {targetScore !== null && (
                  <g data-dot-target="true">
                    <line
                      x1={scoreToX(targetScore, scaleMin, scaleMax)}
                      y1={2}
                      x2={scoreToX(targetScore, scaleMin, scaleMax)}
                      y2={SVG_HEIGHT - 2}
                      className="stroke-rose-600 dark:stroke-rose-400"
                      strokeWidth={1.75}
                      strokeDasharray="3 2"
                    />
                    <title>{`${es.admin.reports.dotPlotTargetLegend}: ${targetScore.toFixed(2)}`}</title>
                  </g>
                )}

                {/* Range connector between lowest and highest perception */}
                {minScore !== null && maxScore !== null && maxScore > minScore && (
                  <line
                    x1={scoreToX(minScore, scaleMin, scaleMax)}
                    y1={TRACK_Y}
                    x2={scoreToX(maxScore, scaleMin, scaleMax)}
                    y2={TRACK_Y}
                    className="stroke-brand-muted"
                    strokeWidth={3.2}
                    strokeOpacity={0.55}
                    strokeLinecap="round"
                  />
                )}

                {/* Perspective markers */}
                {comp.byRelation.map((item) => {
                  const cx = scoreToX(item.mean, scaleMin, scaleMax);
                  const tip = `${relationLabel(item.relation)}: ${item.mean.toFixed(2)}`;

                  if (item.relation === 'MANAGER') {
                    return (
                      <polygon
                        key={item.relation}
                        data-dot-relation="MANAGER"
                        points={diamondPoints(cx, TRACK_Y, 6.2)}
                        className="stroke-brand-surface fill-indigo-600 dark:fill-indigo-400"
                        strokeWidth={1.5}
                      >
                        <title>{tip}</title>
                      </polygon>
                    );
                  }

                  if (item.relation === 'SELF') {
                    return (
                      <circle
                        key={item.relation}
                        data-dot-relation="SELF"
                        cx={cx}
                        cy={TRACK_Y}
                        r={5.8}
                        className="stroke-brand-surface fill-sky-500 dark:fill-sky-400"
                        strokeWidth={1.6}
                      >
                        <title>{tip}</title>
                      </circle>
                    );
                  }

                  if (item.relation === 'PEER') {
                    return (
                      <circle
                        key={item.relation}
                        data-dot-relation="PEER"
                        cx={cx}
                        cy={TRACK_Y}
                        r={5.2}
                        className="stroke-brand-surface fill-amber-500 dark:fill-amber-400"
                        strokeWidth={1.5}
                      >
                        <title>{tip}</title>
                      </circle>
                    );
                  }

                  if (item.relation === 'DIRECT_REPORT') {
                    return (
                      <circle
                        key={item.relation}
                        data-dot-relation="DIRECT_REPORT"
                        cx={cx}
                        cy={TRACK_Y}
                        r={5.2}
                        className="stroke-brand-surface fill-emerald-600 dark:fill-emerald-400"
                        strokeWidth={1.5}
                      >
                        <title>{tip}</title>
                      </circle>
                    );
                  }

                  return (
                    <rect
                      key={item.relation}
                      data-dot-relation="OTHER"
                      x={cx - 4.5}
                      y={TRACK_Y - 4.5}
                      width={9}
                      height={9}
                      rx={1.5}
                      className="stroke-brand-surface fill-slate-500 dark:fill-slate-400"
                      strokeWidth={1.5}
                    >
                      <title>{tip}</title>
                    </rect>
                  );
                })}

                {/* Highlighted Weighted 360° Score Ring */}
                {weightedScore !== null && (
                  <g data-dot-relation="WEIGHTED_360">
                    <circle
                      cx={scoreToX(weightedScore, scaleMin, scaleMax)}
                      cy={TRACK_Y}
                      r={7}
                      className="fill-brand-surface stroke-brand-primary"
                      strokeWidth={2.5}
                    />
                    <circle
                      cx={scoreToX(weightedScore, scaleMin, scaleMax)}
                      cy={TRACK_Y}
                      r={2.5}
                      className="fill-brand-primary"
                    />
                    <title>{`${es.admin.reports.dotPlotWeightedLegend}: ${weightedScore.toFixed(2)}`}</title>
                  </g>
                )}
              </svg>
            </div>
          );
        })}
      </div>

      {/* Aligned scale ticks */}
      <div
        aria-hidden="true"
        className="border-brand-border text-brand-muted flex items-center justify-between border-t px-1 pt-1.5 text-[11px] font-medium tabular-nums"
      >
        {ticks.map((tick) => (
          <span key={tick}>{String(tick)}</span>
        ))}
      </div>

      {/* Accessible Shape + Color Legend */}
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 pt-1 text-xs">
        <span className="text-brand-ink inline-flex items-center gap-1.5 font-semibold">
          <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3.5 shrink-0">
            <circle
              cx={8}
              cy={8}
              r={6}
              className="fill-brand-surface stroke-brand-primary"
              strokeWidth={2.5}
            />
            <circle cx={8} cy={8} r={2.2} className="fill-brand-primary" />
          </svg>
          {es.admin.reports.dotPlotWeightedLegend}
        </span>

        {hasAnyFavorability && (
          <span className="inline-flex items-center gap-1.5 font-medium text-violet-800 dark:text-violet-300">
            <svg viewBox="0 0 18 14" aria-hidden="true" className="h-3 w-4 shrink-0">
              <rect
                x={1}
                y={2}
                width={16}
                height={10}
                rx={3}
                className="fill-violet-500/20 stroke-violet-500/60 dark:fill-violet-400/25 dark:stroke-violet-400/60"
                strokeWidth={1.2}
              />
            </svg>
            {es.admin.reports.dotPlotFavorabilityLegend}
          </span>
        )}

        {hasAnyTarget && (
          <span className="inline-flex items-center gap-1.5 font-medium text-rose-700 dark:text-rose-300">
            <svg viewBox="0 0 14 14" aria-hidden="true" className="size-3 shrink-0">
              <line
                x1={7}
                y1={1}
                x2={7}
                y2={13}
                className="stroke-rose-600 dark:stroke-rose-400"
                strokeWidth={2}
                strokeDasharray="3 2"
              />
            </svg>
            {es.admin.reports.dotPlotTargetLegend}
          </span>
        )}

        {presentRelations.has('SELF') && (
          <span className="text-brand-muted inline-flex items-center gap-1.5 font-medium">
            <svg viewBox="0 0 14 14" aria-hidden="true" className="size-3 shrink-0">
              <circle cx={7} cy={7} r={5.5} className="fill-sky-500 dark:fill-sky-400" />
            </svg>
            {es.relationships.SELF}
          </span>
        )}

        {presentRelations.has('MANAGER') && (
          <span className="text-brand-muted inline-flex items-center gap-1.5 font-medium">
            <svg viewBox="0 0 14 14" aria-hidden="true" className="size-3 shrink-0">
              <polygon points="7,1 13,7 7,13 1,7" className="fill-indigo-600 dark:fill-indigo-400" />
            </svg>
            {es.relationships.MANAGER}
          </span>
        )}

        {presentRelations.has('PEER') && (
          <span className="text-brand-muted inline-flex items-center gap-1.5 font-medium">
            <svg viewBox="0 0 14 14" aria-hidden="true" className="size-3 shrink-0">
              <circle cx={7} cy={7} r={5.5} className="fill-amber-500 dark:fill-amber-400" />
            </svg>
            {es.relationships.PEER}
          </span>
        )}

        {presentRelations.has('DIRECT_REPORT') && (
          <span className="text-brand-muted inline-flex items-center gap-1.5 font-medium">
            <svg viewBox="0 0 14 14" aria-hidden="true" className="size-3 shrink-0">
              <circle cx={7} cy={7} r={5.5} className="fill-emerald-600 dark:fill-emerald-400" />
            </svg>
            {es.relationships.DIRECT_REPORT}
          </span>
        )}

        {presentRelations.has('OTHER') && (
          <span className="text-brand-muted inline-flex items-center gap-1.5 font-medium">
            <svg viewBox="0 0 14 14" aria-hidden="true" className="size-3 shrink-0">
              <rect
                x={2}
                y={2}
                width={10}
                height={10}
                rx={2}
                className="fill-slate-500 dark:fill-slate-400"
              />
            </svg>
            {es.relationships.OTHER}
          </span>
        )}
      </div>
    </div>
  );
}
