import type { AssignmentRelationship } from '../../../../shared/types';
import type { IndividualCompetencyMetricDto, PerformanceBandDto } from '../../../lib/api-types';

export type CompetencyProfileMode = 'radar' | 'polar';

/** Returns true when an evaluatee has at least one completed evaluation to open an individual report. */
export function isEvaluateeReportAvailable(completedCount: number): boolean {
  return completedCount > 0;
}

export interface PolarSectorGeometry {
  readonly competencyId: string;
  readonly name: string;
  readonly mean: number | null;
  readonly orgMean: number | null;
  readonly overlayMean: number | null;
  readonly band: PerformanceBandDto | null;
  readonly startAngle: number;
  readonly endAngle: number;
  readonly midAngle: number;
  readonly radius: number;
  readonly orgRadius: number | null;
  readonly overlayRadius: number | null;
  readonly pathData: string;
  readonly orgArcData: string | null;
  readonly overlayArcData: string | null;
}

function normalizeRadius(
  value: number | null,
  scaleMin: number,
  scaleMax: number,
  maxRadius: number,
): number {
  if (value === null) return 0;
  const span = Math.max(1, scaleMax - scaleMin);
  const clamped = Math.max(scaleMin, Math.min(scaleMax, value));
  const normalized = (clamped - scaleMin) / span;
  // Keep scaleMin at 18% inner radius so even low scores form a legible wedge
  return maxRadius * (0.18 + normalized * 0.82);
}

export function polarToCartesian(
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

function buildWedgePath(
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number,
): string {
  if (radius <= 0) return '';
  const start = polarToCartesian(cx, cy, radius, startAngle);
  const end = polarToCartesian(cx, cy, radius, endAngle);
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
  return [
    `M ${cx.toFixed(1)} ${cy.toFixed(1)}`,
    `L ${start.x.toFixed(1)} ${start.y.toFixed(1)}`,
    `A ${radius.toFixed(1)} ${radius.toFixed(1)} 0 ${String(largeArc)} 1 ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
    'Z',
  ].join(' ');
}

function buildArcPath(cx: number, cy: number, radius: number, startAngle: number, endAngle: number): string {
  if (radius <= 0) return '';
  const start = polarToCartesian(cx, cy, radius, startAngle);
  const end = polarToCartesian(cx, cy, radius, endAngle);
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
  return [
    `M ${start.x.toFixed(1)} ${start.y.toFixed(1)}`,
    `A ${radius.toFixed(1)} ${radius.toFixed(1)} 0 ${String(largeArc)} 1 ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
  ].join(' ');
}

export function computePolarSectors(
  competencies: readonly IndividualCompetencyMetricDto[],
  scaleMin: number,
  scaleMax: number,
  overlayRelation: AssignmentRelationship | null,
  cx = 260,
  cy = 190,
  maxRadius = 118,
): readonly PolarSectorGeometry[] {
  const count = competencies.length;
  if (count === 0) return [];

  const angleStep = (Math.PI * 2) / count;
  const startOffset = -Math.PI / 2;
  const padAngle = Math.min(0.035, angleStep * 0.08);

  return competencies.map((comp, idx) => {
    const startAngle = startOffset + idx * angleStep + padAngle;
    const endAngle = startOffset + (idx + 1) * angleStep - padAngle;
    const midAngle = (startAngle + endAngle) / 2;

    const primaryScore = comp.weightedMean ?? comp.mean;
    const radius = normalizeRadius(primaryScore, scaleMin, scaleMax, maxRadius);
    const orgRadius =
      comp.orgMean !== null ? normalizeRadius(comp.orgMean, scaleMin, scaleMax, maxRadius) : null;
    const overlayMean = overlayRelation
      ? (comp.byRelation.find((r) => r.relation === overlayRelation)?.mean ?? null)
      : null;
    const overlayRadius =
      overlayMean !== null ? normalizeRadius(overlayMean, scaleMin, scaleMax, maxRadius) : null;

    return {
      competencyId: comp.competencyId,
      name: comp.name,
      mean: primaryScore,
      orgMean: comp.orgMean,
      overlayMean,
      band: comp.band,
      startAngle,
      endAngle,
      midAngle,
      radius,
      orgRadius,
      overlayRadius,
      pathData: buildWedgePath(cx, cy, radius, startAngle, endAngle),
      orgArcData: orgRadius !== null ? buildArcPath(cx, cy, orgRadius, startAngle, endAngle) : null,
      overlayArcData:
        overlayRadius !== null ? buildArcPath(cx, cy, overlayRadius, startAngle, endAngle) : null,
    };
  });
}
