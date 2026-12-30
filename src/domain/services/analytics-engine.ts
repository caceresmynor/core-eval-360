import type { HistoricalCompetencySample } from '../ports/repositories';
import { RATING_SCALE } from '../../shared/constants';
import type {
  Answer,
  Assignment,
  Behavior,
  Competency,
  Project,
  Question,
  User,
} from '../../shared/entities';
import { resolveProjectScaleLabels } from '../../shared/scale-labels';
import type {
  AssignmentRelationship,
  EvaluationScope,
  JohariClassification,
  PerspectiveWeights,
  ScaleLabels,
  WeightedPerspectiveKey,
} from '../../shared/types';
import {
  getPerspectiveWeight,
  resolveEffectiveWeights,
  resolveProjectWeights,
  WEIGHTED_PERSPECTIVE_KEYS,
} from '../../shared/weights';

export type AnonymityThreshold = 1 | 2 | 3;

export type ConsensusLevel = 'HIGH' | 'MODERATE' | 'POLARIZED';

export type PerformanceBand = 'OUTSTANDING' | 'SOLID' | 'DEVELOPING' | 'PRIORITY';

export type FavorabilityZone = 'ABOVE_ZONE' | 'IN_ZONE' | 'BELOW_ZONE';

export type PerspectiveAlertType = 'UPWARD_BIAS' | 'HIDDEN_TALENT';

export type DevelopmentInsightCode =
  | 'PRIORITY_GAP'
  | 'CONSENSUS_POLARIZED'
  | 'PERSPECTIVE_UPWARD_BIAS'
  | 'PERSPECTIVE_HIDDEN_TALENT'
  | 'JOHARI_BLIND_SPOT'
  | 'JOHARI_HIDDEN_STRENGTH'
  | 'CONSOLIDATE_STRENGTH';

export interface CompetencyHistoricalBenchmark {
  readonly historicalMean: number;
  readonly favorabilityMin: number;
  readonly favorabilityMax: number;
  readonly sampleEvaluatees: number;
  readonly sampleProjects: number;
  readonly zone: FavorabilityZone | null;
}

export interface HistoricalBenchmarkSummary {
  readonly benchmarkGroup: string;
  readonly historicalMean: number;
  readonly favorabilityMin: number;
  readonly favorabilityMax: number;
  readonly sampleEvaluatees: number;
  readonly sampleProjects: number;
  readonly zone: FavorabilityZone | null;
}

export interface OrgCompetencySummary {
  readonly competencyId: string;
  readonly name: string;
  readonly description: string | null;
  readonly displayOrder: number;
  readonly mean: number | null;
  readonly stdDev: number | null;
  readonly consensusLevel: ConsensusLevel | null;
  readonly band: PerformanceBand | null;
  readonly responseCount: number;
  readonly historicalBenchmark?: CompetencyHistoricalBenchmark | null;
}

export interface CompetencyHighlight {
  readonly competencyId: string;
  readonly name: string;
  readonly mean: number;
  readonly band: PerformanceBand;
}

export interface HeatmapCompetencyCell {
  readonly mean: number | null;
  readonly band: PerformanceBand | null;
  readonly count: number;
}

export interface HeatmapRow {
  readonly evaluateeId: string;
  readonly name: string;
  readonly email: string;
  readonly department?: string | null;
  readonly position?: string | null;
  readonly completedCount: number;
  readonly pendingCount: number;
  readonly overallMean: number | null;
  readonly weightedMean: number | null;
  readonly balancedMean: number | null;
  readonly selfMean: number | null;
  readonly evaluationScope: EvaluationScope;
  readonly orgDelta: number | null;
  readonly overallBand: PerformanceBand | null;
  readonly scoresByCompetency: Readonly<Record<string, HeatmapCompetencyCell>>;
}

export interface ProjectAnalyticsReport {
  readonly projectId: string;
  readonly projectName: string;
  readonly projectStatus: Project['status'];
  readonly tenantName: string;
  readonly generatedAt: number;
  readonly anonymityThreshold: AnonymityThreshold;
  readonly configuredWeights: PerspectiveWeights;
  readonly scaleLabels: ScaleLabels | null;
  readonly benchmarkGroup: string | null;
  readonly historicalBenchmark: HistoricalBenchmarkSummary | null;
  readonly activeDepartment: string | null;
  readonly availableDepartments: readonly string[];
  readonly participationRate: number;
  readonly completedAssignments: number;
  readonly totalAssignments: number;
  readonly evaluatedCount: number;
  readonly totalEvaluatees: number;
  readonly orgOverallMean: number | null;
  readonly orgStdDev: number | null;
  readonly orgConsensusLevel: ConsensusLevel | null;
  readonly scaleMin: number;
  readonly scaleMax: number;
  readonly competencySummary: readonly OrgCompetencySummary[];
  readonly strongestCompetency: CompetencyHighlight | null;
  readonly priorityCompetency: CompetencyHighlight | null;
  readonly heatmap: readonly HeatmapRow[];
}

export interface RelationGroupSummary {
  readonly relation: AssignmentRelationship;
  readonly evaluatorCount: number;
  readonly mean: number | null;
}

export interface CompetencyRelationScore {
  readonly relation: AssignmentRelationship;
  readonly mean: number;
  readonly count: number;
}

export interface BehaviorMetric {
  readonly behaviorId: string;
  readonly behaviorName: string;
  readonly competencyId: string;
  readonly competencyName: string;
  readonly sortOrder: number;
  readonly weightedMean: number | null;
  readonly selfMean: number | null;
  readonly orgMean: number | null;
  readonly deltaVsOrg: number | null;
  readonly stdDev: number | null;
  readonly targetScore: number | null;
  readonly deltaVsTarget: number | null;
  readonly meetsTarget: boolean | null;
  readonly responseCount: number;
  readonly byRelation: readonly CompetencyRelationScore[];
}

export interface IndividualCompetencyMetric {
  readonly competencyId: string;
  readonly name: string;
  readonly description: string | null;
  readonly displayOrder: number;
  readonly mean: number | null;
  readonly weightedMean: number | null;
  readonly selfMean: number | null;
  readonly orgMean: number | null;
  readonly delta: number | null;
  readonly stdDev: number | null;
  readonly consensusLevel: ConsensusLevel | null;
  readonly band: PerformanceBand | null;
  readonly targetScore: number | null;
  readonly deltaVsTarget: number | null;
  readonly historicalBenchmark?: CompetencyHistoricalBenchmark | null;
  readonly responseCount: number;
  readonly byRelation: readonly CompetencyRelationScore[];
  readonly behaviorMetrics: readonly BehaviorMetric[];
}

export interface JohariInsight {
  readonly competencyId: string;
  readonly competencyName: string;
  readonly selfMean: number;
  readonly othersMean: number;
  readonly delta: number;
  readonly classification: JohariClassification;
}

export interface PerspectiveAlert {
  readonly type: PerspectiveAlertType;
  readonly competencyId: string;
  readonly competencyName: string;
  readonly managerMean: number;
  readonly teamMean: number;
  readonly delta: number;
}

export interface BehaviorRankingItem {
  readonly questionId: string;
  readonly competencyId: string;
  readonly competencyName: string;
  readonly prompt: string;
  readonly mean: number;
  readonly orgMean: number | null;
  readonly delta: number | null;
  readonly stdDev: number;
  readonly responseCount: number;
}

export interface DevelopmentInsight {
  readonly code: DevelopmentInsightCode;
  readonly competencyId: string;
  readonly competencyName: string;
  readonly metricValue: number;
  readonly secondaryValue: number | null;
}

export interface QualitativeFeedbackGroup {
  readonly questionId: string;
  readonly competencyName: string;
  readonly prompt: string;
  readonly comments: readonly string[];
}

export interface IndividualAnalyticsReport {
  readonly projectId: string;
  readonly projectName: string;
  readonly tenantName: string;
  readonly generatedAt: number;
  readonly evaluatee: {
    readonly id: string;
    readonly name: string;
    readonly email: string;
    readonly department?: string | null;
    readonly position?: string | null;
  };
  readonly completedAssignments: number;
  readonly totalAssignments: number;
  readonly scaleMin: number;
  readonly scaleMax: number;
  readonly scaleLabels: ScaleLabels | null;
  readonly benchmarkGroup: string | null;
  readonly historicalBenchmark: HistoricalBenchmarkSummary | null;
  readonly anonymityThreshold: AnonymityThreshold;
  readonly anonymityApplied: boolean;
  readonly configuredWeights: PerspectiveWeights;
  readonly effectiveWeights: PerspectiveWeights;
  readonly evaluationScope: EvaluationScope;
  readonly missingPerspectives: readonly WeightedPerspectiveKey[];
  readonly overallMean: number | null;
  readonly weightedMean: number | null;
  readonly balancedMean: number | null;
  readonly selfMean: number | null;
  readonly selfVsOthersDelta: number | null;
  readonly orgMean: number | null;
  readonly orgDelta: number | null;
  readonly percentile: number | null;
  readonly overallStdDev: number | null;
  readonly consensusLevel: ConsensusLevel | null;
  readonly overallBand: PerformanceBand | null;
  readonly relationGroups: readonly RelationGroupSummary[];
  readonly competencies: readonly IndividualCompetencyMetric[];
  readonly behaviorMetrics: readonly BehaviorMetric[];
  readonly johariInsights: readonly JohariInsight[];
  readonly perspectiveAlerts: readonly PerspectiveAlert[];
  readonly topStrengths: readonly BehaviorRankingItem[];
  readonly topOpportunities: readonly BehaviorRankingItem[];
  readonly developmentInsights: readonly DevelopmentInsight[];
  readonly qualitativeFeedback: readonly QualitativeFeedbackGroup[];
}

export interface AnalyticsEngineInput {
  readonly project: Pick<Project, 'id' | 'name' | 'status'> & {
    readonly weightsJson?: string | null | undefined;
    readonly scaleLabelsJson?: string | null | undefined;
    readonly benchmarkGroup?: string | null | undefined;
  };
  readonly tenantName: string;
  readonly competencies: readonly Competency[];
  readonly behaviors?: readonly Behavior[];
  readonly questions: readonly Question[];
  readonly assignments: readonly Assignment[];
  readonly answers: readonly Answer[];
  readonly users: readonly User[];
  readonly anonymityThreshold?: AnonymityThreshold;
  readonly weights?: PerspectiveWeights;
  readonly departmentFilter?: string | null | undefined;
  readonly historicalSamples?: readonly HistoricalCompetencySample[] | undefined;
  readonly generatedAt: number;
}

const PERSPECTIVE_DIVERGENCE_THRESHOLD = 1.0;
const JOHARI_DIVERGENCE_THRESHOLD = 1.0;
export const HISTORICAL_BENCHMARK_MIN_EVALUATEES = 3;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Linear-interpolated percentile (R-7 / PERCENTILE.INC) on an unsorted numeric slice. */
export function computePercentile(values: readonly number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 1) return sorted[0] ?? null;
  const clampedP = Math.max(0, Math.min(1, p));
  const pos = (sorted.length - 1) * clampedP;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const loVal = sorted.at(lo) ?? 0;
  const hiVal = sorted.at(hi) ?? loVal;
  return loVal + (pos - lo) * (hiVal - loVal);
}

export function classifyFavorabilityZone(
  score: number | null,
  min: number,
  max: number,
): FavorabilityZone | null {
  if (score === null) return null;
  if (score > max) return 'ABOVE_ZONE';
  if (score < min) return 'BELOW_ZONE';
  return 'IN_ZONE';
}

interface HistoricalBenchmarkIndex {
  readonly benchmarkGroup: string;
  readonly global: Omit<HistoricalBenchmarkSummary, 'zone'> | null;
  readonly byCompetencyName: ReadonlyMap<string, Omit<CompetencyHistoricalBenchmark, 'zone'>>;
}

function buildHistoricalBenchmarkIndex(
  benchmarkGroup: string | null | undefined,
  samples: readonly HistoricalCompetencySample[] | undefined,
): HistoricalBenchmarkIndex | null {
  const cleanGroup = benchmarkGroup?.trim() ?? '';
  if (!cleanGroup || !samples || samples.length === 0) return null;

  const byComp = new Map<string, { scores: number[]; projects: Set<string>; evaluatees: Set<string> }>();
  const evaluateeScores = new Map<string, number[]>();
  const allProjects = new Set<string>();

  for (const s of samples) {
    if (!Number.isFinite(s.meanScore)) continue;
    const compKey = s.normalizedCompetencyName.trim().toLowerCase();
    const evalKey = `${s.projectKey}:${s.evaluateeKey}`;
    allProjects.add(s.projectKey);

    const evalList = evaluateeScores.get(evalKey);
    if (evalList) evalList.push(s.meanScore);
    else evaluateeScores.set(evalKey, [s.meanScore]);

    const compBucket = byComp.get(compKey);
    if (compBucket) {
      compBucket.scores.push(s.meanScore);
      compBucket.projects.add(s.projectKey);
      compBucket.evaluatees.add(evalKey);
    } else {
      byComp.set(compKey, {
        scores: [s.meanScore],
        projects: new Set([s.projectKey]),
        evaluatees: new Set([evalKey]),
      });
    }
  }

  const globalMeans: number[] = [];
  for (const vals of evaluateeScores.values()) {
    const m = computeMean(vals);
    if (m !== null) globalMeans.push(m);
  }

  let globalSummary: Omit<HistoricalBenchmarkSummary, 'zone'> | null = null;
  if (globalMeans.length >= HISTORICAL_BENCHMARK_MIN_EVALUATEES) {
    const gMean = computeMean(globalMeans);
    const p25 = computePercentile(globalMeans, 0.25);
    const p75 = computePercentile(globalMeans, 0.75);
    if (gMean !== null && p25 !== null && p75 !== null) {
      globalSummary = {
        benchmarkGroup: cleanGroup,
        historicalMean: round2(gMean),
        favorabilityMin: round2(p25),
        favorabilityMax: round2(p75),
        sampleEvaluatees: globalMeans.length,
        sampleProjects: allProjects.size,
      };
    }
  }

  const byCompetencyName = new Map<string, Omit<CompetencyHistoricalBenchmark, 'zone'>>();
  for (const [compKey, bucket] of byComp.entries()) {
    if (bucket.evaluatees.size < HISTORICAL_BENCHMARK_MIN_EVALUATEES) continue;
    const cMean = computeMean(bucket.scores);
    const p25 = computePercentile(bucket.scores, 0.25);
    const p75 = computePercentile(bucket.scores, 0.75);
    if (cMean !== null && p25 !== null && p75 !== null) {
      byCompetencyName.set(compKey, {
        historicalMean: round2(cMean),
        favorabilityMin: round2(p25),
        favorabilityMax: round2(p75),
        sampleEvaluatees: bucket.evaluatees.size,
        sampleProjects: bucket.projects.size,
      });
    }
  }

  if (!globalSummary && byCompetencyName.size === 0) return null;
  return { benchmarkGroup: cleanGroup, global: globalSummary, byCompetencyName };
}

export function computeMean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

/** Population standard deviation (sigma). */
export function computePopulationStdDev(values: readonly number[], precomputedMean?: number): number | null {
  if (values.length === 0) return null;
  if (values.length === 1) return 0;
  const mean = precomputedMean ?? computeMean(values) ?? 0;
  let sumSq = 0;
  for (const v of values) {
    const diff = v - mean;
    sumSq += diff * diff;
  }
  return Math.sqrt(sumSq / values.length);
}

export function classifyConsensus(stdDev: number | null): ConsensusLevel | null {
  if (stdDev === null) return null;
  if (stdDev <= 0.75) return 'HIGH';
  if (stdDev < 1.5) return 'MODERATE';
  return 'POLARIZED';
}

export function classifyBand(
  mean: number | null,
  scaleMin: number,
  scaleMax: number,
): PerformanceBand | null {
  if (mean === null) return null;
  const span = scaleMax - scaleMin;
  const ratio = span > 0 ? (mean - scaleMin) / span : 1;
  if (ratio >= 0.8) return 'OUTSTANDING';
  if (ratio >= 0.6) return 'SOLID';
  if (ratio >= 0.4) return 'DEVELOPING';
  return 'PRIORITY';
}

export function classifyJohari(selfMean: number, othersMean: number): JohariClassification {
  const diff = selfMean - othersMean;
  if (diff >= JOHARI_DIVERGENCE_THRESHOLD) return 'BLIND_SPOT';
  if (diff <= -JOHARI_DIVERGENCE_THRESHOLD) return 'HIDDEN_STRENGTH';
  return 'ALIGNED';
}

/** Deterministic FNV-1a 32-bit hash used to shuffle qualitative comments without leaking insertion order. */
function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function isWeightedPerspectiveKey(relation: AssignmentRelationship): relation is WeightedPerspectiveKey {
  return relation === 'MANAGER' || relation === 'DIRECT_REPORT' || relation === 'PEER';
}

/**
 * Computes exact weighted mean from perspective group means using unrounded proportional
 * renormalization so 270° scores have zero intermediate rounding drift.
 */
function computeWeightedMeanFromGroups(
  configured: PerspectiveWeights,
  meansByKey: ReadonlyMap<WeightedPerspectiveKey, number>,
): number | null {
  const presentKeys = WEIGHTED_PERSPECTIVE_KEYS.filter((k) => meansByKey.has(k));
  if (presentKeys.length === 0) return null;

  let weightSum = 0;
  for (const key of presentKeys) {
    weightSum += getPerspectiveWeight(configured, key);
  }

  let acc = 0;
  if (weightSum > 0) {
    for (const key of presentKeys) {
      const m = meansByKey.get(key);
      if (m !== undefined) {
        acc += (getPerspectiveWeight(configured, key) / weightSum) * m;
      }
    }
  } else {
    for (const key of presentKeys) {
      const m = meansByKey.get(key);
      if (m !== undefined) {
        acc += m / presentKeys.length;
      }
    }
  }
  return acc;
}

interface NormalizedContext {
  readonly scaleMin: number;
  readonly scaleMax: number;
  readonly scaleLabels: ScaleLabels | null;
  readonly configuredWeights: PerspectiveWeights;
  readonly sortedCompetencies: readonly Competency[];
  readonly competencyById: ReadonlyMap<string, Competency>;
  readonly behaviorsByCompetency: ReadonlyMap<string, readonly Behavior[]>;
  readonly ratingQuestions: readonly Question[];
  readonly openQuestions: readonly Question[];
  readonly questionById: ReadonlyMap<string, Question>;
  readonly completedAssignments: readonly Assignment[];
  readonly answersByAssignmentId: ReadonlyMap<string, readonly Answer[]>;
  readonly orgRatingValues: readonly number[];
  readonly orgRatingsByCompetency: ReadonlyMap<string, readonly number[]>;
  readonly orgRatingsByBehavior: ReadonlyMap<string, readonly number[]>;
  readonly orgRatingsByQuestion: ReadonlyMap<string, readonly number[]>;
  readonly evaluateeCompletedMap: ReadonlyMap<string, readonly Assignment[]>;
  readonly evaluateePendingCount: ReadonlyMap<string, number>;
  readonly userById: ReadonlyMap<string, User>;
}

function buildContext(input: AnalyticsEngineInput): NormalizedContext {
  const configuredWeights = input.weights ?? resolveProjectWeights(input.project.weightsJson);
  const scaleLabels = resolveProjectScaleLabels(input.project.scaleLabelsJson);

  const sortedCompetencies = [...input.competencies].sort(
    (a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name),
  );
  const competencyById = new Map(sortedCompetencies.map((c) => [c.id, c]));

  const behaviorsByCompetency = new Map<string, Behavior[]>();
  const sortedBehaviors = [...(input.behaviors ?? [])].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
  );
  for (const beh of sortedBehaviors) {
    const list = behaviorsByCompetency.get(beh.competencyId);
    if (list) list.push(beh);
    else behaviorsByCompetency.set(beh.competencyId, [beh]);
  }

  const sortedQuestions = [...input.questions].sort(
    (a, b) => a.displayOrder - b.displayOrder || a.id.localeCompare(b.id),
  );
  const ratingQuestions = sortedQuestions.filter((q) => q.type === 'RATING');
  const openQuestions = sortedQuestions.filter((q) => q.type === 'OPEN');
  const questionById = new Map(sortedQuestions.map((q) => [q.id, q]));

  let scaleMin: number = RATING_SCALE.min;
  let scaleMax: number = RATING_SCALE.max;
  if (ratingQuestions.length > 0) {
    scaleMin = Math.min(...ratingQuestions.map((q) => q.scaleMin));
    scaleMax = Math.max(...ratingQuestions.map((q) => q.scaleMax));
  }

  const completedAssignments = input.assignments.filter((a) => a.status === 'COMPLETED');
  const completedIds = new Set(completedAssignments.map((a) => a.id));

  const answersByAssignmentId = new Map<string, Answer[]>();
  for (const answer of input.answers) {
    if (!completedIds.has(answer.assignmentId)) continue;
    const list = answersByAssignmentId.get(answer.assignmentId);
    if (list) list.push(answer);
    else answersByAssignmentId.set(answer.assignmentId, [answer]);
  }

  // Organizational 360° benchmark strictly excludes SELF (weight 0% by methodology)
  const orgRatingValues: number[] = [];
  const orgRatingsByCompetency = new Map<string, number[]>();
  const orgRatingsByBehavior = new Map<string, number[]>();
  const orgRatingsByQuestion = new Map<string, number[]>();

  for (const assignment of completedAssignments) {
    if (assignment.relationship === 'SELF') continue;
    const asgnAnswers = answersByAssignmentId.get(assignment.id) ?? [];
    for (const ans of asgnAnswers) {
      if (ans.ratingValue === null) continue;
      const question = questionById.get(ans.questionId);
      if (question?.type !== 'RATING') continue;

      orgRatingValues.push(ans.ratingValue);

      const compBucket = orgRatingsByCompetency.get(question.competencyId);
      if (compBucket) compBucket.push(ans.ratingValue);
      else orgRatingsByCompetency.set(question.competencyId, [ans.ratingValue]);

      if (question.behaviorId) {
        const behBucket = orgRatingsByBehavior.get(question.behaviorId);
        if (behBucket) behBucket.push(ans.ratingValue);
        else orgRatingsByBehavior.set(question.behaviorId, [ans.ratingValue]);
      }

      const qBucket = orgRatingsByQuestion.get(question.id);
      if (qBucket) qBucket.push(ans.ratingValue);
      else orgRatingsByQuestion.set(question.id, [ans.ratingValue]);
    }
  }

  const evaluateeCompletedMap = new Map<string, Assignment[]>();
  const evaluateePendingCount = new Map<string, number>();

  for (const assignment of input.assignments) {
    if (assignment.status === 'COMPLETED') {
      const list = evaluateeCompletedMap.get(assignment.evaluateeId);
      if (list) list.push(assignment);
      else evaluateeCompletedMap.set(assignment.evaluateeId, [assignment]);
    } else {
      evaluateePendingCount.set(
        assignment.evaluateeId,
        (evaluateePendingCount.get(assignment.evaluateeId) ?? 0) + 1,
      );
    }
  }

  const userById = new Map(input.users.map((u) => [u.id, u]));

  return {
    scaleMin,
    scaleMax,
    scaleLabels,
    configuredWeights,
    sortedCompetencies,
    competencyById,
    behaviorsByCompetency,
    ratingQuestions,
    openQuestions,
    questionById,
    completedAssignments,
    answersByAssignmentId,
    orgRatingValues,
    orgRatingsByCompetency,
    orgRatingsByBehavior,
    orgRatingsByQuestion,
    evaluateeCompletedMap,
    evaluateePendingCount,
    userById,
  };
}

interface EvaluateeRatingStats {
  /** All third-party ratings (strictly excluding SELF). */
  readonly othersRatings: readonly number[];
  /** Unweighted mean of third-party perspective group means (excluding SELF). */
  readonly balancedMean: number | null;
  /** Weighted 360°/270° mean of third-party perspective groups (excluding SELF). */
  readonly weightedMean: number | null;
  /** Self-evaluation ratings (SELF only). */
  readonly selfRatings: readonly number[];
  /** Self-evaluation mean (SELF only). */
  readonly selfMean: number | null;
  /** Third-party ratings per competency (excluding SELF). */
  readonly othersRatingsByCompetency: ReadonlyMap<string, readonly number[]>;
  /** Third-party ratings per competency broken down by weighted perspective key. */
  readonly weightedRatingsByCompetency: ReadonlyMap<string, ReadonlyMap<WeightedPerspectiveKey, number[]>>;
  /** SELF ratings per competency. */
  readonly selfRatingsByCompetency: ReadonlyMap<string, readonly number[]>;
  /** Third-party ratings per behavior (excluding SELF). */
  readonly othersRatingsByBehavior: ReadonlyMap<string, readonly number[]>;
  /** Third-party ratings per behavior broken down by weighted perspective key. */
  readonly weightedRatingsByBehavior: ReadonlyMap<string, ReadonlyMap<WeightedPerspectiveKey, number[]>>;
  /** SELF ratings per behavior. */
  readonly selfRatingsByBehavior: ReadonlyMap<string, readonly number[]>;
  /** Present third-party weighted perspective keys with >= 1 rating. */
  readonly presentPerspectives: ReadonlySet<WeightedPerspectiveKey>;
}

function collectEvaluateeRatingStats(
  ctx: NormalizedContext,
  evaluateeAssignments: readonly Assignment[],
): EvaluateeRatingStats {
  const othersRatings: number[] = [];
  const selfRatings: number[] = [];
  const othersRatingsByCompetency = new Map<string, number[]>();
  const weightedRatingsByCompetency = new Map<string, Map<WeightedPerspectiveKey, number[]>>();
  const selfRatingsByCompetency = new Map<string, number[]>();
  const othersRatingsByBehavior = new Map<string, number[]>();
  const weightedRatingsByBehavior = new Map<string, Map<WeightedPerspectiveKey, number[]>>();
  const selfRatingsByBehavior = new Map<string, number[]>();
  const ratingsByOthersRelation = new Map<AssignmentRelationship, number[]>();
  const ratingsByWeightedKey = new Map<WeightedPerspectiveKey, number[]>();

  for (const assignment of evaluateeAssignments) {
    const asgnAnswers = ctx.answersByAssignmentId.get(assignment.id) ?? [];
    for (const ans of asgnAnswers) {
      if (ans.ratingValue === null) continue;
      const question = ctx.questionById.get(ans.questionId);
      if (question?.type !== 'RATING') continue;

      if (assignment.relationship === 'SELF') {
        selfRatings.push(ans.ratingValue);
        const selfCompBucket = selfRatingsByCompetency.get(question.competencyId);
        if (selfCompBucket) selfCompBucket.push(ans.ratingValue);
        else selfRatingsByCompetency.set(question.competencyId, [ans.ratingValue]);

        if (question.behaviorId) {
          const selfBehBucket = selfRatingsByBehavior.get(question.behaviorId);
          if (selfBehBucket) selfBehBucket.push(ans.ratingValue);
          else selfRatingsByBehavior.set(question.behaviorId, [ans.ratingValue]);
        }
        continue;
      }

      othersRatings.push(ans.ratingValue);

      const compBucket = othersRatingsByCompetency.get(question.competencyId);
      if (compBucket) compBucket.push(ans.ratingValue);
      else othersRatingsByCompetency.set(question.competencyId, [ans.ratingValue]);

      if (question.behaviorId) {
        const behBucket = othersRatingsByBehavior.get(question.behaviorId);
        if (behBucket) behBucket.push(ans.ratingValue);
        else othersRatingsByBehavior.set(question.behaviorId, [ans.ratingValue]);
      }

      const relBucket = ratingsByOthersRelation.get(assignment.relationship);
      if (relBucket) relBucket.push(ans.ratingValue);
      else ratingsByOthersRelation.set(assignment.relationship, [ans.ratingValue]);

      if (isWeightedPerspectiveKey(assignment.relationship)) {
        const wBucket = ratingsByWeightedKey.get(assignment.relationship);
        if (wBucket) wBucket.push(ans.ratingValue);
        else ratingsByWeightedKey.set(assignment.relationship, [ans.ratingValue]);

        let compWeightMap = weightedRatingsByCompetency.get(question.competencyId);
        if (!compWeightMap) {
          compWeightMap = new Map<WeightedPerspectiveKey, number[]>();
          weightedRatingsByCompetency.set(question.competencyId, compWeightMap);
        }
        const compKeyBucket = compWeightMap.get(assignment.relationship);
        if (compKeyBucket) compKeyBucket.push(ans.ratingValue);
        else compWeightMap.set(assignment.relationship, [ans.ratingValue]);

        if (question.behaviorId) {
          let behWeightMap = weightedRatingsByBehavior.get(question.behaviorId);
          if (!behWeightMap) {
            behWeightMap = new Map<WeightedPerspectiveKey, number[]>();
            weightedRatingsByBehavior.set(question.behaviorId, behWeightMap);
          }
          const behKeyBucket = behWeightMap.get(assignment.relationship);
          if (behKeyBucket) behKeyBucket.push(ans.ratingValue);
          else behWeightMap.set(assignment.relationship, [ans.ratingValue]);
        }
      }
    }
  }

  const groupMeans: number[] = [];
  for (const vals of ratingsByOthersRelation.values()) {
    const m = computeMean(vals);
    if (m !== null) groupMeans.push(m);
  }
  const balancedMean = computeMean(groupMeans);

  const weightedMeansByKey = new Map<WeightedPerspectiveKey, number>();
  const presentPerspectives = new Set<WeightedPerspectiveKey>();
  for (const [key, vals] of ratingsByWeightedKey.entries()) {
    const m = computeMean(vals);
    if (m !== null) {
      weightedMeansByKey.set(key, m);
      presentPerspectives.add(key);
    }
  }

  const weightedMean =
    computeWeightedMeanFromGroups(ctx.configuredWeights, weightedMeansByKey) ?? computeMean(othersRatings);
  const selfMean = computeMean(selfRatings);

  return {
    othersRatings,
    balancedMean,
    weightedMean,
    selfRatings,
    selfMean,
    othersRatingsByCompetency,
    weightedRatingsByCompetency,
    selfRatingsByCompetency,
    othersRatingsByBehavior,
    weightedRatingsByBehavior,
    selfRatingsByBehavior,
    presentPerspectives,
  };
}

/**
 * Pure organizational psychometric report computation (project-wide KPIs, competencies & heatmap).
 * Strictly excludes `SELF` from organizational benchmarks and third-party competency scores.
 * Supports optional department slicing and anonymous historical benchmark (P25-P75).
 */
export function computeOrganizationalReport(input: AnalyticsEngineInput): ProjectAnalyticsReport {
  const anonymityThreshold: AnonymityThreshold = input.anonymityThreshold ?? 3;
  const userMapAll = new Map(input.users.map((u) => [u.id, u]));

  const deptSet = new Set<string>();
  for (const a of input.assignments) {
    const dept = userMapAll.get(a.evaluateeId)?.department?.trim();
    if (dept) deptSet.add(dept);
  }
  const availableDepartments = [...deptSet].sort((a, b) => a.localeCompare(b, 'es'));

  const rawDeptFilter = input.departmentFilter?.trim() ?? '';
  const activeDepartment = rawDeptFilter.length > 0 ? rawDeptFilter : null;
  const normalizedDeptFilter = activeDepartment ? activeDepartment.toLowerCase() : null;

  const filteredAssignments = normalizedDeptFilter
    ? input.assignments.filter(
        (a) =>
          (userMapAll.get(a.evaluateeId)?.department?.trim().toLowerCase() ?? '') === normalizedDeptFilter,
      )
    : input.assignments;

  const effectiveInput: AnalyticsEngineInput = normalizedDeptFilter
    ? { ...input, assignments: filteredAssignments }
    : input;

  const ctx = buildContext(effectiveInput);
  const rawBenchmarkGroup = input.project.benchmarkGroup?.trim() ?? '';
  const benchmarkGroup = rawBenchmarkGroup.length > 0 ? rawBenchmarkGroup : null;
  const histIndex = buildHistoricalBenchmarkIndex(benchmarkGroup, input.historicalSamples);

  const totalAssignments = filteredAssignments.length;
  const completedAssignments = ctx.completedAssignments.length;
  const participationRate =
    totalAssignments > 0 ? round1((completedAssignments / totalAssignments) * 100) : 0;

  const orgRawMean = computeMean(ctx.orgRatingValues);
  const orgOverallMean = orgRawMean !== null ? round2(orgRawMean) : null;
  // Global consensus = average of intra-competency sigmas (never a mixed array across competencies).
  const orgCompetencyStdDevs: number[] = [];

  const competencySummary: OrgCompetencySummary[] = ctx.sortedCompetencies.map((comp) => {
    const values = ctx.orgRatingsByCompetency.get(comp.id) ?? [];
    const rawMean = computeMean(values);
    const rawStdDev = computePopulationStdDev(values, rawMean ?? undefined);
    if (rawStdDev !== null) orgCompetencyStdDevs.push(rawStdDev);
    const roundedMean = rawMean !== null ? round2(rawMean) : null;
    const compHist = histIndex?.byCompetencyName.get(comp.name.trim().toLowerCase()) ?? null;
    return {
      competencyId: comp.id,
      name: comp.name,
      description: comp.description,
      displayOrder: comp.displayOrder,
      mean: roundedMean,
      stdDev: rawStdDev !== null ? round2(rawStdDev) : null,
      consensusLevel: classifyConsensus(rawStdDev),
      band: classifyBand(rawMean, ctx.scaleMin, ctx.scaleMax),
      responseCount: values.length,
      historicalBenchmark: compHist
        ? {
            ...compHist,
            zone: classifyFavorabilityZone(roundedMean, compHist.favorabilityMin, compHist.favorabilityMax),
          }
        : null,
    };
  });

  const orgRawStdDev = computeMean(orgCompetencyStdDevs);
  const orgStdDev = orgRawStdDev !== null ? round2(orgRawStdDev) : null;
  const orgConsensusLevel = classifyConsensus(orgRawStdDev);

  const scoredCompetencies = competencySummary.filter(
    (c): c is OrgCompetencySummary & { mean: number; band: PerformanceBand } =>
      c.mean !== null && c.band !== null,
  );

  let strongestCompetency: CompetencyHighlight | null = null;
  let priorityCompetency: CompetencyHighlight | null = null;

  if (scoredCompetencies.length > 0) {
    const byHighest = [...scoredCompetencies].sort(
      (a, b) => b.mean - a.mean || a.displayOrder - b.displayOrder,
    );
    const byLowest = [...scoredCompetencies].sort(
      (a, b) => a.mean - b.mean || a.displayOrder - b.displayOrder,
    );
    const top = byHighest[0];
    const bottom = byLowest[0];
    if (top) {
      strongestCompetency = {
        competencyId: top.competencyId,
        name: top.name,
        mean: top.mean,
        band: top.band,
      };
    }
    if (bottom) {
      priorityCompetency = {
        competencyId: bottom.competencyId,
        name: bottom.name,
        mean: bottom.mean,
        band: bottom.band,
      };
    }
  }

  const allEvaluateeIds = new Set<string>(filteredAssignments.map((a) => a.evaluateeId));

  const heatmapRows: HeatmapRow[] = [];
  let evaluatedCount = 0;

  for (const evaluateeId of allEvaluateeIds) {
    const user = ctx.userById.get(evaluateeId);
    const completedList = ctx.evaluateeCompletedMap.get(evaluateeId) ?? [];
    const pendingCount = ctx.evaluateePendingCount.get(evaluateeId) ?? 0;
    const stats = collectEvaluateeRatingStats(ctx, completedList);
    const weightRes = resolveEffectiveWeights(ctx.configuredWeights, stats.presentPerspectives);

    const rawMean = computeMean(stats.othersRatings);
    if (completedList.length > 0 && (rawMean !== null || stats.selfMean !== null)) {
      evaluatedCount += 1;
    }

    const scoresByCompetencyEntries: [string, HeatmapCompetencyCell][] = ctx.sortedCompetencies.map(
      (comp) => {
        const compVals = stats.othersRatingsByCompetency.get(comp.id) ?? [];
        const compMean = computeMean(compVals);
        return [
          comp.id,
          {
            mean: compMean !== null ? round2(compMean) : null,
            band: classifyBand(compMean, ctx.scaleMin, ctx.scaleMax),
            count: compVals.length,
          },
        ];
      },
    );

    const overallMean = rawMean !== null ? round2(rawMean) : null;
    const weightedMean = stats.weightedMean !== null ? round2(stats.weightedMean) : null;
    const balancedMean = stats.balancedMean !== null ? round2(stats.balancedMean) : null;
    const selfMean = stats.selfMean !== null ? round2(stats.selfMean) : null;
    const primaryScore = stats.weightedMean ?? rawMean;
    const orgDelta = primaryScore !== null && orgRawMean !== null ? round2(primaryScore - orgRawMean) : null;

    heatmapRows.push({
      evaluateeId,
      name: user?.name ?? 'Colaborador',
      email: user?.email ?? '',
      department: user?.department ?? null,
      position: user?.position ?? null,
      completedCount: completedList.length,
      pendingCount,
      overallMean,
      weightedMean,
      balancedMean,
      selfMean,
      evaluationScope: weightRes.evaluationScope,
      orgDelta,
      overallBand: classifyBand(primaryScore, ctx.scaleMin, ctx.scaleMax),
      scoresByCompetency: Object.fromEntries(scoresByCompetencyEntries),
    });
  }

  heatmapRows.sort((a, b) => {
    const scoreA = a.weightedMean ?? a.overallMean;
    const scoreB = b.weightedMean ?? b.overallMean;
    if (scoreA !== null && scoreB !== null) {
      return scoreB - scoreA || a.name.localeCompare(b.name);
    }
    if (scoreA !== null) return -1;
    if (scoreB !== null) return 1;
    return a.name.localeCompare(b.name);
  });

  const historicalBenchmark: HistoricalBenchmarkSummary | null = histIndex?.global
    ? {
        ...histIndex.global,
        zone: classifyFavorabilityZone(
          orgOverallMean,
          histIndex.global.favorabilityMin,
          histIndex.global.favorabilityMax,
        ),
      }
    : null;

  return {
    projectId: input.project.id,
    projectName: input.project.name,
    projectStatus: input.project.status,
    tenantName: input.tenantName,
    generatedAt: input.generatedAt,
    anonymityThreshold,
    configuredWeights: ctx.configuredWeights,
    scaleLabels: ctx.scaleLabels,
    benchmarkGroup,
    historicalBenchmark,
    activeDepartment,
    availableDepartments,
    participationRate,
    completedAssignments,
    totalAssignments,
    evaluatedCount,
    totalEvaluatees: allEvaluateeIds.size,
    orgOverallMean,
    orgStdDev,
    orgConsensusLevel,
    scaleMin: ctx.scaleMin,
    scaleMax: ctx.scaleMax,
    competencySummary,
    strongestCompetency,
    priorityCompetency,
    heatmap: heatmapRows,
  };
}

interface VisibleRelationBucket {
  readonly relation: AssignmentRelationship;
  readonly assignments: readonly Assignment[];
}

function applyKAnonymity(
  completedForEvaluatee: readonly Assignment[],
  threshold: AnonymityThreshold,
): {
  readonly visibleBuckets: readonly VisibleRelationBucket[];
  readonly anonymityApplied: boolean;
} {
  const selfAssignments: Assignment[] = [];
  const managerAssignments: Assignment[] = [];
  const peerAssignments: Assignment[] = [];
  const directReportAssignments: Assignment[] = [];
  const rawOtherAssignments: Assignment[] = [];

  for (const assignment of completedForEvaluatee) {
    if (assignment.relationship === 'SELF') {
      selfAssignments.push(assignment);
    } else if (assignment.relationship === 'MANAGER') {
      managerAssignments.push(assignment);
    } else if (assignment.relationship === 'PEER') {
      peerAssignments.push(assignment);
    } else if (assignment.relationship === 'DIRECT_REPORT') {
      directReportAssignments.push(assignment);
    } else {
      rawOtherAssignments.push(assignment);
    }
  }

  const visibleBuckets: VisibleRelationBucket[] = [];
  const pooledOther: Assignment[] = [...rawOtherAssignments];
  let anonymityApplied = false;

  // SELF and MANAGER are always shown whenever >= 1 response exists (360° standard)
  if (selfAssignments.length >= 1) {
    visibleBuckets.push({ relation: 'SELF', assignments: selfAssignments });
  }

  if (managerAssignments.length >= 1) {
    visibleBuckets.push({ relation: 'MANAGER', assignments: managerAssignments });
  }

  // Non-manager third-party groups require >= threshold; otherwise merged into OTHER
  if (peerAssignments.length >= threshold) {
    visibleBuckets.push({ relation: 'PEER', assignments: peerAssignments });
  } else if (peerAssignments.length > 0) {
    pooledOther.push(...peerAssignments);
    anonymityApplied = true;
  }

  if (directReportAssignments.length >= threshold) {
    visibleBuckets.push({ relation: 'DIRECT_REPORT', assignments: directReportAssignments });
  } else if (directReportAssignments.length > 0) {
    pooledOther.push(...directReportAssignments);
    anonymityApplied = true;
  }

  // Pooled OTHER is shown only if its combined count meets threshold; otherwise suppressed
  if (pooledOther.length >= threshold) {
    visibleBuckets.push({ relation: 'OTHER', assignments: pooledOther });
  } else if (pooledOther.length > 0) {
    anonymityApplied = true;
  }

  return { visibleBuckets, anonymityApplied };
}

/**
 * Pure individual psychometric report computation with:
 * - Configurable 360° perspective weights + automatic 270° renormalization
 * - Strict exclusion of `SELF` from third-party 360° scores (SELF weight = 0%)
 * - Johari Window (`BLIND_SPOT`, `HIDDEN_STRENGTH`, `ALIGNED`)
 * - k-Anonymity for PEER / DIRECT_REPORT while keeping SELF & MANAGER visible
 * - Perspective divergence detection, behavior ranking, PDI insights, and anonymized feedback
 */
export function computeIndividualReport(
  input: AnalyticsEngineInput,
  evaluatee: Pick<User, 'id' | 'name' | 'email'> & {
    readonly department?: string | null | undefined;
    readonly position?: string | null | undefined;
  },
): IndividualAnalyticsReport {
  const anonymityThreshold: AnonymityThreshold = input.anonymityThreshold ?? 3;
  const ctx = buildContext(input);
  const rawBenchmarkGroup = input.project.benchmarkGroup?.trim() ?? '';
  const benchmarkGroup = rawBenchmarkGroup.length > 0 ? rawBenchmarkGroup : null;
  const histIndex = buildHistoricalBenchmarkIndex(benchmarkGroup, input.historicalSamples);

  const orgRawMean = computeMean(ctx.orgRatingValues);
  const evaluateeAllAssignments = input.assignments.filter((a) => a.evaluateeId === evaluatee.id);
  const completedForEvaluatee = ctx.evaluateeCompletedMap.get(evaluatee.id) ?? [];
  const completedThirdParty = completedForEvaluatee.filter((a) => a.relationship !== 'SELF');

  const stats = collectEvaluateeRatingStats(ctx, completedForEvaluatee);
  const weightResolution = resolveEffectiveWeights(ctx.configuredWeights, stats.presentPerspectives);

  const overallRawMean = computeMean(stats.othersRatings);
  // Global consensus = average of intra-competency sigmas (never a mixed array across competencies).
  const competencyStdDevs: number[] = [];
  const weightedRawMean = stats.weightedMean;
  const selfRawMean = stats.selfMean;
  const primaryScore = weightedRawMean ?? overallRawMean;

  // Compute percentile among all evaluatees in the project who have completed third-party ratings (>= 2)
  const peerScores: number[] = [];
  for (const [, asgnList] of ctx.evaluateeCompletedMap.entries()) {
    const eStats = collectEvaluateeRatingStats(ctx, asgnList);
    const m = eStats.weightedMean ?? computeMean(eStats.othersRatings);
    if (m !== null) peerScores.push(m);
  }

  let percentile: number | null = null;
  if (primaryScore !== null && peerScores.length >= 2) {
    const roundedTarget = round2(primaryScore);
    let below = 0;
    let equal = 0;
    for (const m of peerScores) {
      const r = round2(m);
      if (r < roundedTarget) below += 1;
      else if (r === roundedTarget) equal += 1;
    }
    const equalOthers = Math.max(0, equal - 1);
    percentile = round1(((below + 0.5 * equalOthers) / (peerScores.length - 1)) * 100);
  }

  const { visibleBuckets, anonymityApplied } = applyKAnonymity(completedForEvaluatee, anonymityThreshold);

  const relationGroups: RelationGroupSummary[] = visibleBuckets.map((bucket) => {
    const bucketValues: number[] = [];
    for (const asgn of bucket.assignments) {
      const asgnAnswers = ctx.answersByAssignmentId.get(asgn.id) ?? [];
      for (const ans of asgnAnswers) {
        if (ans.ratingValue === null) continue;
        const q = ctx.questionById.get(ans.questionId);
        if (q?.type === 'RATING') bucketValues.push(ans.ratingValue);
      }
    }
    const bucketMean = computeMean(bucketValues);
    return {
      relation: bucket.relation,
      evaluatorCount: bucket.assignments.length,
      mean: bucketMean !== null ? round2(bucketMean) : null,
    };
  });

  // Per-competency metrics + perspective divergence detector + Johari Window
  const perspectiveAlerts: PerspectiveAlert[] = [];
  const johariInsights: JohariInsight[] = [];

  const competencies: IndividualCompetencyMetric[] = ctx.sortedCompetencies.map((comp) => {
    const compOthersValues = stats.othersRatingsByCompetency.get(comp.id) ?? [];
    const compRawMean = computeMean(compOthersValues);
    const compRawStdDev = computePopulationStdDev(compOthersValues, compRawMean ?? undefined);
    if (compRawStdDev !== null) competencyStdDevs.push(compRawStdDev);

    const compSelfValues = stats.selfRatingsByCompetency.get(comp.id) ?? [];
    const compSelfRawMean = computeMean(compSelfValues);

    const compWeightMap = stats.weightedRatingsByCompetency.get(comp.id);
    const compKeyMeans = new Map<WeightedPerspectiveKey, number>();
    if (compWeightMap) {
      for (const [k, vals] of compWeightMap.entries()) {
        const m = computeMean(vals);
        if (m !== null) compKeyMeans.set(k, m);
      }
    }
    const compWeightedRawMean =
      computeWeightedMeanFromGroups(ctx.configuredWeights, compKeyMeans) ?? compRawMean;

    const orgCompValues = ctx.orgRatingsByCompetency.get(comp.id) ?? [];
    const orgCompRawMean = computeMean(orgCompValues);

    const byRelation: CompetencyRelationScore[] = [];
    let managerCompValues: number[] = [];
    const visibleNonManagerThirdPartyValues: number[] = [];

    for (const bucket of visibleBuckets) {
      const vals: number[] = [];
      for (const asgn of bucket.assignments) {
        const asgnAnswers = ctx.answersByAssignmentId.get(asgn.id) ?? [];
        for (const ans of asgnAnswers) {
          if (ans.ratingValue === null) continue;
          const q = ctx.questionById.get(ans.questionId);
          if (q?.type === 'RATING' && q.competencyId === comp.id) {
            vals.push(ans.ratingValue);
          }
        }
      }
      const bucketMean = computeMean(vals);
      if (bucketMean !== null) {
        byRelation.push({
          relation: bucket.relation,
          mean: round2(bucketMean),
          count: vals.length,
        });
        if (bucket.relation === 'MANAGER') {
          managerCompValues = vals;
        } else if (bucket.relation !== 'SELF') {
          visibleNonManagerThirdPartyValues.push(...vals);
        }
      }
    }

    const managerMean = computeMean(managerCompValues);
    const teamMean = computeMean(visibleNonManagerThirdPartyValues);
    if (managerMean !== null && teamMean !== null) {
      const diff = managerMean - teamMean;
      if (Math.abs(diff) >= PERSPECTIVE_DIVERGENCE_THRESHOLD) {
        perspectiveAlerts.push({
          type: diff > 0 ? 'UPWARD_BIAS' : 'HIDDEN_TALENT',
          competencyId: comp.id,
          competencyName: comp.name,
          managerMean: round2(managerMean),
          teamMean: round2(teamMean),
          delta: round2(diff),
        });
      }
    }

    // Johari Window classification: compare SELF vs 360° others weighted score
    const othersReference = compWeightedRawMean ?? compRawMean;
    if (compSelfRawMean !== null && othersReference !== null) {
      const roundedSelf = round2(compSelfRawMean);
      const roundedOthers = round2(othersReference);
      const johariDelta = round2(compSelfRawMean - othersReference);
      johariInsights.push({
        competencyId: comp.id,
        competencyName: comp.name,
        selfMean: roundedSelf,
        othersMean: roundedOthers,
        delta: johariDelta,
        classification: classifyJohari(compSelfRawMean, othersReference),
      });
    }

    const primaryCompScore = compWeightedRawMean ?? compRawMean;

    // Competency target score = mean of targetScore across RATING questions belonging to this competency
    const compTargetValues = ctx.ratingQuestions.flatMap((q) =>
      q.competencyId === comp.id && q.targetScore !== null ? [q.targetScore] : [],
    );
    const compTargetRawMean = computeMean(compTargetValues);
    const compTargetScore = compTargetRawMean !== null ? round2(compTargetRawMean) : null;
    const compDeltaVsTarget =
      primaryCompScore !== null && compTargetRawMean !== null
        ? round2(primaryCompScore - compTargetRawMean)
        : null;

    // Level 2: Per-behavior metrics (only behaviors linked to questions with answers)
    const compBehaviorList = ctx.behaviorsByCompetency.get(comp.id) ?? [];
    const compBehaviorMetrics: BehaviorMetric[] = [];
    for (const beh of compBehaviorList) {
      const behOthersValues = stats.othersRatingsByBehavior.get(beh.id) ?? [];
      const behSelfValues = stats.selfRatingsByBehavior.get(beh.id) ?? [];
      if (behOthersValues.length === 0 && behSelfValues.length === 0) continue;

      const behRawMean = computeMean(behOthersValues);
      const behRawStdDev = computePopulationStdDev(behOthersValues, behRawMean ?? undefined);
      const behSelfRawMean = computeMean(behSelfValues);

      const behWeightMap = stats.weightedRatingsByBehavior.get(beh.id);
      const behKeyMeans = new Map<WeightedPerspectiveKey, number>();
      if (behWeightMap) {
        for (const [k, vals] of behWeightMap.entries()) {
          const m = computeMean(vals);
          if (m !== null) behKeyMeans.set(k, m);
        }
      }
      const behWeightedRawMean =
        computeWeightedMeanFromGroups(ctx.configuredWeights, behKeyMeans) ?? behRawMean;

      const orgBehValues = ctx.orgRatingsByBehavior.get(beh.id) ?? [];
      const orgBehRawMean = computeMean(orgBehValues);

      const behTargetValues = ctx.ratingQuestions.flatMap((q) =>
        q.behaviorId === beh.id && q.targetScore !== null ? [q.targetScore] : [],
      );
      const behTargetRawMean = computeMean(behTargetValues);

      const behByRelation: CompetencyRelationScore[] = [];
      for (const bucket of visibleBuckets) {
        const vals: number[] = [];
        for (const asgn of bucket.assignments) {
          const asgnAnswers = ctx.answersByAssignmentId.get(asgn.id) ?? [];
          for (const ans of asgnAnswers) {
            if (ans.ratingValue === null) continue;
            const q = ctx.questionById.get(ans.questionId);
            if (q?.type === 'RATING' && q.behaviorId === beh.id) {
              vals.push(ans.ratingValue);
            }
          }
        }
        const bucketMean = computeMean(vals);
        if (bucketMean !== null) {
          behByRelation.push({
            relation: bucket.relation,
            mean: round2(bucketMean),
            count: vals.length,
          });
        }
      }

      const roundedBehWeighted = behWeightedRawMean !== null ? round2(behWeightedRawMean) : null;
      const roundedBehTarget = behTargetRawMean !== null ? round2(behTargetRawMean) : null;
      const behDeltaVsTarget =
        behWeightedRawMean !== null && behTargetRawMean !== null
          ? round2(behWeightedRawMean - behTargetRawMean)
          : null;

      compBehaviorMetrics.push({
        behaviorId: beh.id,
        behaviorName: beh.name,
        competencyId: comp.id,
        competencyName: comp.name,
        sortOrder: beh.sortOrder,
        weightedMean: roundedBehWeighted,
        selfMean: behSelfRawMean !== null ? round2(behSelfRawMean) : null,
        orgMean: orgBehRawMean !== null ? round2(orgBehRawMean) : null,
        deltaVsOrg:
          behWeightedRawMean !== null && orgBehRawMean !== null
            ? round2(behWeightedRawMean - orgBehRawMean)
            : null,
        stdDev: behRawStdDev !== null ? round2(behRawStdDev) : null,
        targetScore: roundedBehTarget,
        deltaVsTarget: behDeltaVsTarget,
        meetsTarget:
          roundedBehWeighted !== null && roundedBehTarget !== null
            ? roundedBehWeighted >= roundedBehTarget
            : null,
        responseCount: behOthersValues.length,
        byRelation: behByRelation,
      });
    }

    const compHist = histIndex?.byCompetencyName.get(comp.name.trim().toLowerCase()) ?? null;
    const roundedPrimaryComp = primaryCompScore !== null ? round2(primaryCompScore) : null;

    return {
      competencyId: comp.id,
      name: comp.name,
      description: comp.description,
      displayOrder: comp.displayOrder,
      mean: compRawMean !== null ? round2(compRawMean) : null,
      weightedMean: compWeightedRawMean !== null ? round2(compWeightedRawMean) : null,
      selfMean: compSelfRawMean !== null ? round2(compSelfRawMean) : null,
      orgMean: orgCompRawMean !== null ? round2(orgCompRawMean) : null,
      delta:
        primaryCompScore !== null && orgCompRawMean !== null
          ? round2(primaryCompScore - orgCompRawMean)
          : null,
      stdDev: compRawStdDev !== null ? round2(compRawStdDev) : null,
      consensusLevel: classifyConsensus(compRawStdDev),
      band: classifyBand(primaryCompScore, ctx.scaleMin, ctx.scaleMax),
      targetScore: compTargetScore,
      deltaVsTarget: compDeltaVsTarget,
      historicalBenchmark: compHist
        ? {
            ...compHist,
            zone: classifyFavorabilityZone(
              roundedPrimaryComp,
              compHist.favorabilityMin,
              compHist.favorabilityMax,
            ),
          }
        : null,
      responseCount: compOthersValues.length,
      byRelation,
      behaviorMetrics: compBehaviorMetrics,
    };
  });

  const allBehaviorMetrics: BehaviorMetric[] = competencies.flatMap((c) => c.behaviorMetrics);

  const overallRawStdDev = computeMean(competencyStdDevs);

  // Behavior ranking (individual RATING questions — strictly third-party evaluators)
  const questionRatingsMap = new Map<string, number[]>();
  for (const asgn of completedThirdParty) {
    const asgnAnswers = ctx.answersByAssignmentId.get(asgn.id) ?? [];
    for (const ans of asgnAnswers) {
      if (ans.ratingValue === null) continue;
      const q = ctx.questionById.get(ans.questionId);
      if (q?.type !== 'RATING') continue;
      const bucket = questionRatingsMap.get(q.id);
      if (bucket) bucket.push(ans.ratingValue);
      else questionRatingsMap.set(q.id, [ans.ratingValue]);
    }
  }

  const scoredQuestions: BehaviorRankingItem[] = [];
  for (const q of ctx.ratingQuestions) {
    const vals = questionRatingsMap.get(q.id) ?? [];
    const qMean = computeMean(vals);
    if (qMean === null) continue;
    const qStdDev = computePopulationStdDev(vals, qMean) ?? 0;
    const orgQMean = computeMean(ctx.orgRatingsByQuestion.get(q.id) ?? []);
    const compName = ctx.competencyById.get(q.competencyId)?.name ?? '';

    scoredQuestions.push({
      questionId: q.id,
      competencyId: q.competencyId,
      competencyName: compName,
      prompt: q.prompt,
      mean: round2(qMean),
      orgMean: orgQMean !== null ? round2(orgQMean) : null,
      delta: orgQMean !== null ? round2(qMean - orgQMean) : null,
      stdDev: round2(qStdDev),
      responseCount: vals.length,
    });
  }

  const topStrengths = [...scoredQuestions]
    .sort(
      (a, b) =>
        b.mean - a.mean || (b.delta ?? 0) - (a.delta ?? 0) || a.questionId.localeCompare(b.questionId),
    )
    .slice(0, 3);

  const strengthIds = new Set(topStrengths.map((s) => s.questionId));
  const opportunityPool = scoredQuestions.filter((q) => !strengthIds.has(q.questionId));

  const topOpportunities = [...opportunityPool]
    .sort(
      (a, b) =>
        a.mean - b.mean || (a.delta ?? 0) - (b.delta ?? 0) || a.questionId.localeCompare(b.questionId),
    )
    .slice(0, 3);

  // Deterministic PDI insights based on gaps, consensus polarization, perspective divergence, and Johari Window
  const developmentInsights: DevelopmentInsight[] = [];
  const scoredComps = competencies.filter(
    (c): c is IndividualCompetencyMetric & { mean: number } => c.mean !== null,
  );

  // 1. Top 2 largest development gaps
  const gapCandidates = [...scoredComps].sort(
    (a, b) =>
      (a.weightedMean ?? a.mean) - (b.weightedMean ?? b.mean) ||
      (a.delta ?? 0) - (b.delta ?? 0) ||
      a.displayOrder - b.displayOrder,
  );
  const priorityGaps = gapCandidates
    .filter((c) => c.band === 'PRIORITY' || c.band === 'DEVELOPING' || (c.delta !== null && c.delta < 0))
    .slice(0, 2);

  for (const gap of priorityGaps) {
    developmentInsights.push({
      code: 'PRIORITY_GAP',
      competencyId: gap.competencyId,
      competencyName: gap.name,
      metricValue: gap.weightedMean ?? gap.mean,
      secondaryValue: gap.delta,
    });
  }

  // 2. Consensus polarization alerts
  const polarizedComps = scoredComps
    .filter((c) => c.consensusLevel === 'POLARIZED' && c.stdDev !== null)
    .sort((a, b) => (b.stdDev ?? 0) - (a.stdDev ?? 0))
    .slice(0, 2);

  for (const pol of polarizedComps) {
    developmentInsights.push({
      code: 'CONSENSUS_POLARIZED',
      competencyId: pol.competencyId,
      competencyName: pol.name,
      metricValue: pol.stdDev ?? 0,
      secondaryValue: pol.weightedMean ?? pol.mean,
    });
  }

  // 3. Perspective divergence insights (Manager vs Team)
  for (const alert of perspectiveAlerts.slice(0, 2)) {
    developmentInsights.push({
      code: alert.type === 'UPWARD_BIAS' ? 'PERSPECTIVE_UPWARD_BIAS' : 'PERSPECTIVE_HIDDEN_TALENT',
      competencyId: alert.competencyId,
      competencyName: alert.competencyName,
      metricValue: Math.abs(alert.delta),
      secondaryValue: alert.managerMean,
    });
  }

  // 4. Johari Window insights (Blind Spots & Hidden Strengths)
  // metricValue stores the exact absolute gap |selfMean - othersMean| so PDI matches the Johari card & perspective alerts.
  const johariBlindSpots = johariInsights
    .filter((j) => j.classification === 'BLIND_SPOT')
    .sort((a, b) => b.delta - a.delta)
    .slice(0, 2);
  for (const bs of johariBlindSpots) {
    developmentInsights.push({
      code: 'JOHARI_BLIND_SPOT',
      competencyId: bs.competencyId,
      competencyName: bs.competencyName,
      metricValue: round2(Math.abs(bs.delta)),
      secondaryValue: bs.selfMean,
    });
  }

  const johariHiddenStrengths = johariInsights
    .filter((j) => j.classification === 'HIDDEN_STRENGTH')
    .sort((a, b) => a.delta - b.delta)
    .slice(0, 2);
  for (const hs of johariHiddenStrengths) {
    developmentInsights.push({
      code: 'JOHARI_HIDDEN_STRENGTH',
      competencyId: hs.competencyId,
      competencyName: hs.competencyName,
      metricValue: round2(Math.abs(hs.delta)),
      secondaryValue: hs.othersMean,
    });
  }

  // 5. Consolidate strength fallback
  if (developmentInsights.length === 0 && scoredComps.length > 0) {
    const strongest = [...scoredComps].sort(
      (a, b) => (b.weightedMean ?? b.mean) - (a.weightedMean ?? a.mean),
    )[0];
    if (strongest) {
      developmentInsights.push({
        code: 'CONSOLIDATE_STRENGTH',
        competencyId: strongest.competencyId,
        competencyName: strongest.name,
        metricValue: strongest.weightedMean ?? strongest.mean,
        secondaryValue: strongest.delta,
      });
    }
  }

  // Anonymized qualitative feedback: third-party comments only, stripped of author/timestamp & hash-sorted
  const qualitativeFeedback: QualitativeFeedbackGroup[] = ctx.openQuestions.map((q) => {
    const rawComments: string[] = [];
    for (const asgn of completedThirdParty) {
      const asgnAnswers = ctx.answersByAssignmentId.get(asgn.id) ?? [];
      for (const ans of asgnAnswers) {
        if (ans.questionId !== q.id) continue;
        const cleaned = ans.textValue?.trim() ?? '';
        if (cleaned.length > 0) rawComments.push(cleaned);
      }
    }

    const sortedComments = [...rawComments].sort((a, b) => {
      const ha = fnv1a32(`${input.project.id}:${q.id}:${a}`);
      const hb = fnv1a32(`${input.project.id}:${q.id}:${b}`);
      return ha - hb || a.localeCompare(b);
    });

    return {
      questionId: q.id,
      competencyName: ctx.competencyById.get(q.competencyId)?.name ?? '',
      prompt: q.prompt,
      comments: sortedComments,
    };
  });

  const roundedWeighted = weightedRawMean !== null ? round2(weightedRawMean) : null;
  const roundedSelf = selfRawMean !== null ? round2(selfRawMean) : null;
  const selfVsOthersDelta =
    selfRawMean !== null && primaryScore !== null ? round2(selfRawMean - primaryScore) : null;
  const roundedPrimary = primaryScore !== null ? round2(primaryScore) : null;

  const historicalBenchmark: HistoricalBenchmarkSummary | null = histIndex?.global
    ? {
        ...histIndex.global,
        zone: classifyFavorabilityZone(
          roundedPrimary,
          histIndex.global.favorabilityMin,
          histIndex.global.favorabilityMax,
        ),
      }
    : null;

  return {
    projectId: input.project.id,
    projectName: input.project.name,
    tenantName: input.tenantName,
    generatedAt: input.generatedAt,
    evaluatee: {
      id: evaluatee.id,
      name: evaluatee.name,
      email: evaluatee.email,
      department: evaluatee.department ?? null,
      position: evaluatee.position ?? null,
    },
    completedAssignments: completedForEvaluatee.length,
    totalAssignments: evaluateeAllAssignments.length,
    scaleMin: ctx.scaleMin,
    scaleMax: ctx.scaleMax,
    scaleLabels: ctx.scaleLabels,
    benchmarkGroup,
    historicalBenchmark,
    anonymityThreshold,
    anonymityApplied,
    configuredWeights: weightResolution.configuredWeights,
    effectiveWeights: weightResolution.effectiveWeights,
    evaluationScope: weightResolution.evaluationScope,
    missingPerspectives: weightResolution.missingPerspectives,
    overallMean: overallRawMean !== null ? round2(overallRawMean) : null,
    weightedMean: roundedWeighted,
    balancedMean: stats.balancedMean !== null ? round2(stats.balancedMean) : null,
    selfMean: roundedSelf,
    selfVsOthersDelta,
    orgMean: orgRawMean !== null ? round2(orgRawMean) : null,
    orgDelta: primaryScore !== null && orgRawMean !== null ? round2(primaryScore - orgRawMean) : null,
    percentile,
    overallStdDev: overallRawStdDev !== null ? round2(overallRawStdDev) : null,
    consensusLevel: classifyConsensus(overallRawStdDev),
    overallBand: classifyBand(primaryScore, ctx.scaleMin, ctx.scaleMax),
    relationGroups,
    competencies,
    behaviorMetrics: allBehaviorMetrics,
    johariInsights,
    perspectiveAlerts,
    topStrengths,
    topOpportunities,
    developmentInsights,
    qualitativeFeedback,
  };
}
