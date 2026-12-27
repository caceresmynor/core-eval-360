import type { EvaluationScope, PerspectiveWeights, WeightedPerspectiveKey } from './types';

/**
 * Pure TypeScript 360° / 270° perspective weighting helpers.
 * Safe to import from `src/domain/`, `src/api/`, `src/infra/` and `src/web/`.
 *
 * Methodology rule:
 * - `SELF` always has weight `0%` in the 360° others score (used exclusively for Johari contrast).
 * - Configured weights cover `MANAGER`, `DIRECT_REPORT`, and `PEER` and MUST sum to `100`.
 * - When an evaluatee lacks completed responses in one or more weighted groups (e.g. no `DIRECT_REPORT`),
 *   remaining weights are proportionally renormalized to sum to `100%` (`270°` or `PARTIAL`).
 */

export const WEIGHTED_PERSPECTIVE_KEYS: readonly WeightedPerspectiveKey[] = [
  'MANAGER',
  'DIRECT_REPORT',
  'PEER',
] as const;

export const DEFAULT_PERSPECTIVE_WEIGHTS: PerspectiveWeights = {
  MANAGER: 50,
  DIRECT_REPORT: 30,
  PEER: 20,
};

export interface PerspectiveWeightPreset {
  readonly id: 'balanced_50_30_20' | 'hierarchical_70_20_10' | 'equal';
  readonly weights: PerspectiveWeights;
}

export const PERSPECTIVE_WEIGHT_PRESETS: readonly PerspectiveWeightPreset[] = [
  {
    id: 'balanced_50_30_20',
    weights: { MANAGER: 50, DIRECT_REPORT: 30, PEER: 20 },
  },
  {
    id: 'hierarchical_70_20_10',
    weights: { MANAGER: 70, DIRECT_REPORT: 20, PEER: 10 },
  },
  {
    id: 'equal',
    weights: { MANAGER: 34, DIRECT_REPORT: 33, PEER: 33 },
  },
];

const SUM_TOLERANCE = 0.01;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function getPerspectiveWeight(weights: PerspectiveWeights, key: WeightedPerspectiveKey): number {
  switch (key) {
    case 'MANAGER':
      return weights.MANAGER;
    case 'DIRECT_REPORT':
      return weights.DIRECT_REPORT;
    case 'PEER':
      return weights.PEER;
  }
}

export function isValidPerspectiveWeights(candidate: unknown): candidate is PerspectiveWeights {
  if (candidate === null || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return false;
  }
  const manager: unknown = Reflect.get(candidate, 'MANAGER');
  const directReport: unknown = Reflect.get(candidate, 'DIRECT_REPORT');
  const peer: unknown = Reflect.get(candidate, 'PEER');

  if (
    typeof manager !== 'number' ||
    typeof directReport !== 'number' ||
    typeof peer !== 'number' ||
    !Number.isFinite(manager) ||
    !Number.isFinite(directReport) ||
    !Number.isFinite(peer)
  ) {
    return false;
  }
  if (manager < 0 || directReport < 0 || peer < 0 || manager > 100 || directReport > 100 || peer > 100) {
    return false;
  }
  return Math.abs(manager + directReport + peer - 100) <= SUM_TOLERANCE;
}

/**
 * Resolves `projects.weights_json` to valid `PerspectiveWeights`, falling back safely
 * to `{ MANAGER: 50, DIRECT_REPORT: 30, PEER: 20 }` when NULL or malformed.
 */
export function resolveProjectWeights(weightsJson: string | null | undefined): PerspectiveWeights {
  if (!weightsJson || weightsJson.trim().length === 0) {
    return { ...DEFAULT_PERSPECTIVE_WEIGHTS };
  }
  try {
    const parsed: unknown = JSON.parse(weightsJson);
    if (isValidPerspectiveWeights(parsed)) {
      return {
        MANAGER: round2(parsed.MANAGER),
        DIRECT_REPORT: round2(parsed.DIRECT_REPORT),
        PEER: round2(parsed.PEER),
      };
    }
  } catch {
    // Fall back safely to default 50/30/20 weights.
  }
  return { ...DEFAULT_PERSPECTIVE_WEIGHTS };
}

export function serializeProjectWeights(weights: PerspectiveWeights): string {
  return JSON.stringify({
    MANAGER: round2(weights.MANAGER),
    DIRECT_REPORT: round2(weights.DIRECT_REPORT),
    PEER: round2(weights.PEER),
  });
}

export interface EffectiveWeightResolution {
  readonly configuredWeights: PerspectiveWeights;
  readonly effectiveWeights: PerspectiveWeights;
  readonly presentPerspectives: readonly WeightedPerspectiveKey[];
  readonly missingPerspectives: readonly WeightedPerspectiveKey[];
  readonly evaluationScope: EvaluationScope;
  readonly renormalized: boolean;
}

/**
 * Computes effective (renormalized) weights given which third-party perspective groups
 * actually have completed ratings for an evaluatee.
 *
 * - All 3 present (`MANAGER`, `DIRECT_REPORT`, `PEER`) -> `evaluationScope = "360"`.
 * - Exactly 2 present (e.g. missing `DIRECT_REPORT` for an individual contributor) -> `evaluationScope = "270"`.
 * - 1 or 0 present -> `evaluationScope = "PARTIAL"`.
 */
export function resolveEffectiveWeights(
  configured: PerspectiveWeights,
  presentSet: ReadonlySet<WeightedPerspectiveKey>,
): EffectiveWeightResolution {
  const presentPerspectives = WEIGHTED_PERSPECTIVE_KEYS.filter((k) => presentSet.has(k));
  const missingPerspectives = WEIGHTED_PERSPECTIVE_KEYS.filter((k) => !presentSet.has(k));

  const evaluationScope: EvaluationScope =
    presentPerspectives.length === 3 ? '360' : presentPerspectives.length === 2 ? '270' : 'PARTIAL';

  if (presentPerspectives.length === 0) {
    return {
      configuredWeights: configured,
      effectiveWeights: { MANAGER: 0, DIRECT_REPORT: 0, PEER: 0 },
      presentPerspectives,
      missingPerspectives,
      evaluationScope,
      renormalized: false,
    };
  }

  let presentWeightSum = 0;
  for (const key of presentPerspectives) {
    presentWeightSum += getPerspectiveWeight(configured, key);
  }

  // If every present group had configured weight 0 (edge case), distribute evenly among present groups.
  const rawEffective = new Map<WeightedPerspectiveKey, number>([
    ['MANAGER', 0],
    ['DIRECT_REPORT', 0],
    ['PEER', 0],
  ]);

  if (presentWeightSum > 0) {
    for (const key of presentPerspectives) {
      rawEffective.set(key, (getPerspectiveWeight(configured, key) / presentWeightSum) * 100);
    }
  } else {
    const equalShare = 100 / presentPerspectives.length;
    for (const key of presentPerspectives) {
      rawEffective.set(key, equalShare);
    }
  }

  const effectiveWeights: PerspectiveWeights = {
    MANAGER: round2(rawEffective.get('MANAGER') ?? 0),
    DIRECT_REPORT: round2(rawEffective.get('DIRECT_REPORT') ?? 0),
    PEER: round2(rawEffective.get('PEER') ?? 0),
  };

  const renormalized =
    missingPerspectives.length > 0 &&
    (effectiveWeights.MANAGER !== configured.MANAGER ||
      effectiveWeights.DIRECT_REPORT !== configured.DIRECT_REPORT ||
      effectiveWeights.PEER !== configured.PEER);

  return {
    configuredWeights: configured,
    effectiveWeights,
    presentPerspectives,
    missingPerspectives,
    evaluationScope,
    renormalized,
  };
}
