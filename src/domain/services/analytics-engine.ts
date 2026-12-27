import { RATING_SCALE } from '../../shared/constants';
import type { Answer, Assignment, Competency, Project, Question, User } from '../../shared/entities';
import type { AssignmentRelationship } from '../../shared/types';

export type AnonymityThreshold = 1 | 2 | 3;

export type ConsensusLevel = 'HIGH' | 'MODERATE' | 'POLARIZED';

export type PerformanceBand = 'OUTSTANDING' | 'SOLID' | 'DEVELOPING' | 'PRIORITY';

export type PerspectiveAlertType = 'UPWARD_BIAS' | 'HIDDEN_TALENT';

export type DevelopmentInsightCode =
  | 'PRIORITY_GAP'
  | 'CONSENSUS_POLARIZED'
  | 'PERSPECTIVE_UPWARD_BIAS'
  | 'PERSPECTIVE_HIDDEN_TALENT'
  | 'CONSOLIDATE_STRENGTH';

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
  readonly completedCount: number;
  readonly pendingCount: number;
  readonly overallMean: number | null;
  readonly balancedMean: number | null;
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

export interface IndividualCompetencyMetric {
  readonly competencyId: string;
  readonly name: string;
  readonly description: string | null;
  readonly displayOrder: number;
  readonly mean: number | null;
  readonly orgMean: number | null;
  readonly delta: number | null;
  readonly stdDev: number | null;
  readonly consensusLevel: ConsensusLevel | null;
  readonly band: PerformanceBand | null;
  readonly responseCount: number;
  readonly byRelation: readonly CompetencyRelationScore[];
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
  };
  readonly completedAssignments: number;
  readonly totalAssignments: number;
  readonly scaleMin: number;
  readonly scaleMax: number;
  readonly anonymityThreshold: AnonymityThreshold;
  readonly anonymityApplied: boolean;
  readonly overallMean: number | null;
  readonly balancedMean: number | null;
  readonly orgMean: number | null;
  readonly orgDelta: number | null;
  readonly percentile: number | null;
  readonly overallStdDev: number | null;
  readonly consensusLevel: ConsensusLevel | null;
  readonly overallBand: PerformanceBand | null;
  readonly relationGroups: readonly RelationGroupSummary[];
  readonly competencies: readonly IndividualCompetencyMetric[];
  readonly perspectiveAlerts: readonly PerspectiveAlert[];
  readonly topStrengths: readonly BehaviorRankingItem[];
  readonly topOpportunities: readonly BehaviorRankingItem[];
  readonly developmentInsights: readonly DevelopmentInsight[];
  readonly qualitativeFeedback: readonly QualitativeFeedbackGroup[];
}

export interface AnalyticsEngineInput {
  readonly project: Pick<Project, 'id' | 'name' | 'status'>;
  readonly tenantName: string;
  readonly competencies: readonly Competency[];
  readonly questions: readonly Question[];
  readonly assignments: readonly Assignment[];
  readonly answers: readonly Answer[];
  readonly users: readonly User[];
  readonly anonymityThreshold?: AnonymityThreshold;
  readonly generatedAt: number;
}

const PERSPECTIVE_DIVERGENCE_THRESHOLD = 1.0;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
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

/** Deterministic FNV-1a 32-bit hash used to shuffle qualitative comments without leaking insertion order. */
function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

interface NormalizedContext {
  readonly scaleMin: number;
  readonly scaleMax: number;
  readonly sortedCompetencies: readonly Competency[];
  readonly competencyById: ReadonlyMap<string, Competency>;
  readonly ratingQuestions: readonly Question[];
  readonly openQuestions: readonly Question[];
  readonly questionById: ReadonlyMap<string, Question>;
  readonly completedAssignments: readonly Assignment[];
  readonly answersByAssignmentId: ReadonlyMap<string, readonly Answer[]>;
  readonly orgRatingValues: readonly number[];
  readonly orgRatingsByCompetency: ReadonlyMap<string, readonly number[]>;
  readonly orgRatingsByQuestion: ReadonlyMap<string, readonly number[]>;
  readonly evaluateeCompletedMap: ReadonlyMap<string, readonly Assignment[]>;
  readonly evaluateePendingCount: ReadonlyMap<string, number>;
  readonly userById: ReadonlyMap<string, User>;
}

function buildContext(input: AnalyticsEngineInput): NormalizedContext {
  const sortedCompetencies = [...input.competencies].sort(
    (a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name),
  );
  const competencyById = new Map(sortedCompetencies.map((c) => [c.id, c]));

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

  const orgRatingValues: number[] = [];
  const orgRatingsByCompetency = new Map<string, number[]>();
  const orgRatingsByQuestion = new Map<string, number[]>();

  for (const assignment of completedAssignments) {
    const asgnAnswers = answersByAssignmentId.get(assignment.id) ?? [];
    for (const ans of asgnAnswers) {
      if (ans.ratingValue === null) continue;
      const question = questionById.get(ans.questionId);
      if (question?.type !== 'RATING') continue;

      orgRatingValues.push(ans.ratingValue);

      const compBucket = orgRatingsByCompetency.get(question.competencyId);
      if (compBucket) compBucket.push(ans.ratingValue);
      else orgRatingsByCompetency.set(question.competencyId, [ans.ratingValue]);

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
    sortedCompetencies,
    competencyById,
    ratingQuestions,
    openQuestions,
    questionById,
    completedAssignments,
    answersByAssignmentId,
    orgRatingValues,
    orgRatingsByCompetency,
    orgRatingsByQuestion,
    evaluateeCompletedMap,
    evaluateePendingCount,
    userById,
  };
}

function collectEvaluateeRatingStats(
  ctx: NormalizedContext,
  evaluateeAssignments: readonly Assignment[],
): {
  readonly allRatings: readonly number[];
  readonly balancedMean: number | null;
  readonly ratingsByCompetency: ReadonlyMap<string, readonly number[]>;
} {
  const allRatings: number[] = [];
  const ratingsByCompetency = new Map<string, number[]>();
  const ratingsByRawRelation = new Map<AssignmentRelationship, number[]>();

  for (const assignment of evaluateeAssignments) {
    const asgnAnswers = ctx.answersByAssignmentId.get(assignment.id) ?? [];
    for (const ans of asgnAnswers) {
      if (ans.ratingValue === null) continue;
      const question = ctx.questionById.get(ans.questionId);
      if (question?.type !== 'RATING') continue;

      allRatings.push(ans.ratingValue);

      const compBucket = ratingsByCompetency.get(question.competencyId);
      if (compBucket) compBucket.push(ans.ratingValue);
      else ratingsByCompetency.set(question.competencyId, [ans.ratingValue]);

      const relBucket = ratingsByRawRelation.get(assignment.relationship);
      if (relBucket) relBucket.push(ans.ratingValue);
      else ratingsByRawRelation.set(assignment.relationship, [ans.ratingValue]);
    }
  }

  const groupMeans: number[] = [];
  for (const vals of ratingsByRawRelation.values()) {
    const m = computeMean(vals);
    if (m !== null) groupMeans.push(m);
  }
  const balancedMean = computeMean(groupMeans);

  return { allRatings, balancedMean, ratingsByCompetency };
}

/**
 * Pure organizational psychometric report computation (project-wide KPIs, competencies & heatmap).
 */
export function computeOrganizationalReport(input: AnalyticsEngineInput): ProjectAnalyticsReport {
  const anonymityThreshold: AnonymityThreshold = input.anonymityThreshold ?? 3;
  const ctx = buildContext(input);

  const totalAssignments = input.assignments.length;
  const completedAssignments = ctx.completedAssignments.length;
  const participationRate =
    totalAssignments > 0 ? round1((completedAssignments / totalAssignments) * 100) : 0;

  const orgRawMean = computeMean(ctx.orgRatingValues);
  const orgRawStdDev = computePopulationStdDev(ctx.orgRatingValues, orgRawMean ?? undefined);
  const orgOverallMean = orgRawMean !== null ? round2(orgRawMean) : null;
  const orgStdDev = orgRawStdDev !== null ? round2(orgRawStdDev) : null;
  const orgConsensusLevel = classifyConsensus(orgRawStdDev);

  const competencySummary: OrgCompetencySummary[] = ctx.sortedCompetencies.map((comp) => {
    const values = ctx.orgRatingsByCompetency.get(comp.id) ?? [];
    const rawMean = computeMean(values);
    const rawStdDev = computePopulationStdDev(values, rawMean ?? undefined);
    return {
      competencyId: comp.id,
      name: comp.name,
      description: comp.description,
      displayOrder: comp.displayOrder,
      mean: rawMean !== null ? round2(rawMean) : null,
      stdDev: rawStdDev !== null ? round2(rawStdDev) : null,
      consensusLevel: classifyConsensus(rawStdDev),
      band: classifyBand(rawMean, ctx.scaleMin, ctx.scaleMax),
      responseCount: values.length,
    };
  });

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

  const allEvaluateeIds = new Set<string>(input.assignments.map((a) => a.evaluateeId));

  const heatmapRows: HeatmapRow[] = [];
  let evaluatedCount = 0;

  for (const evaluateeId of allEvaluateeIds) {
    const user = ctx.userById.get(evaluateeId);
    const completedList = ctx.evaluateeCompletedMap.get(evaluateeId) ?? [];
    const pendingCount = ctx.evaluateePendingCount.get(evaluateeId) ?? 0;
    const stats = collectEvaluateeRatingStats(ctx, completedList);

    const rawMean = computeMean(stats.allRatings);
    if (completedList.length > 0 && rawMean !== null) {
      evaluatedCount += 1;
    }

    const scoresByCompetencyEntries: [string, HeatmapCompetencyCell][] = ctx.sortedCompetencies.map(
      (comp) => {
        const compVals = stats.ratingsByCompetency.get(comp.id) ?? [];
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
    const balancedMean = stats.balancedMean !== null ? round2(stats.balancedMean) : null;
    const orgDelta = rawMean !== null && orgRawMean !== null ? round2(rawMean - orgRawMean) : null;

    heatmapRows.push({
      evaluateeId,
      name: user?.name ?? 'Colaborador',
      email: user?.email ?? '',
      completedCount: completedList.length,
      pendingCount,
      overallMean,
      balancedMean,
      orgDelta,
      overallBand: classifyBand(rawMean, ctx.scaleMin, ctx.scaleMax),
      scoresByCompetency: Object.fromEntries(scoresByCompetencyEntries),
    });
  }

  heatmapRows.sort((a, b) => {
    if (a.overallMean !== null && b.overallMean !== null) {
      return b.overallMean - a.overallMean || a.name.localeCompare(b.name);
    }
    if (a.overallMean !== null) return -1;
    if (b.overallMean !== null) return 1;
    return a.name.localeCompare(b.name);
  });

  return {
    projectId: input.project.id,
    projectName: input.project.name,
    projectStatus: input.project.status,
    tenantName: input.tenantName,
    generatedAt: input.generatedAt,
    anonymityThreshold,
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
  const managerAssignments: Assignment[] = [];
  const peerAssignments: Assignment[] = [];
  const directReportAssignments: Assignment[] = [];
  const rawOtherAssignments: Assignment[] = [];

  for (const assignment of completedForEvaluatee) {
    if (assignment.relationship === 'MANAGER') {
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

  // MANAGER is shown whenever >= 1 response exists (360° standard)
  if (managerAssignments.length >= 1) {
    visibleBuckets.push({ relation: 'MANAGER', assignments: managerAssignments });
  }

  // Non-manager groups require >= threshold; otherwise merged into OTHER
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
 * Pure individual psychometric report computation with k-Anonymity, perspective divergence
 * detection, behavior ranking, deterministic PDI insights, and anonymized qualitative feedback.
 */
export function computeIndividualReport(
  input: AnalyticsEngineInput,
  evaluatee: Pick<User, 'id' | 'name' | 'email'>,
): IndividualAnalyticsReport {
  const anonymityThreshold: AnonymityThreshold = input.anonymityThreshold ?? 3;
  const ctx = buildContext(input);

  const orgRawMean = computeMean(ctx.orgRatingValues);
  const evaluateeAllAssignments = input.assignments.filter((a) => a.evaluateeId === evaluatee.id);
  const completedForEvaluatee = ctx.evaluateeCompletedMap.get(evaluatee.id) ?? [];

  const stats = collectEvaluateeRatingStats(ctx, completedForEvaluatee);
  const overallRawMean = computeMean(stats.allRatings);
  const overallRawStdDev = computePopulationStdDev(stats.allRatings, overallRawMean ?? undefined);

  // Compute percentile among all evaluatees in the project who have completed ratings (>= 2 evaluatees)
  const peerMeans: number[] = [];
  for (const [, asgnList] of ctx.evaluateeCompletedMap.entries()) {
    const eStats = collectEvaluateeRatingStats(ctx, asgnList);
    const m = computeMean(eStats.allRatings);
    if (m !== null) peerMeans.push(m);
  }

  let percentile: number | null = null;
  if (overallRawMean !== null && peerMeans.length >= 2) {
    const roundedTarget = round2(overallRawMean);
    let below = 0;
    let equal = 0;
    for (const m of peerMeans) {
      const r = round2(m);
      if (r < roundedTarget) below += 1;
      else if (r === roundedTarget) equal += 1;
    }
    const equalOthers = Math.max(0, equal - 1);
    percentile = round1(((below + 0.5 * equalOthers) / (peerMeans.length - 1)) * 100);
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

  // Per-competency metrics + perspective divergence detector
  const perspectiveAlerts: PerspectiveAlert[] = [];

  const competencies: IndividualCompetencyMetric[] = ctx.sortedCompetencies.map((comp) => {
    const compValues = stats.ratingsByCompetency.get(comp.id) ?? [];
    const compRawMean = computeMean(compValues);
    const compRawStdDev = computePopulationStdDev(compValues, compRawMean ?? undefined);

    const orgCompValues = ctx.orgRatingsByCompetency.get(comp.id) ?? [];
    const orgCompRawMean = computeMean(orgCompValues);

    const byRelation: CompetencyRelationScore[] = [];
    let managerCompValues: number[] = [];
    const visibleNonManagerValues: number[] = [];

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
        } else {
          visibleNonManagerValues.push(...vals);
        }
      }
    }

    const managerMean = computeMean(managerCompValues);
    const teamMean = computeMean(visibleNonManagerValues);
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

    return {
      competencyId: comp.id,
      name: comp.name,
      description: comp.description,
      displayOrder: comp.displayOrder,
      mean: compRawMean !== null ? round2(compRawMean) : null,
      orgMean: orgCompRawMean !== null ? round2(orgCompRawMean) : null,
      delta: compRawMean !== null && orgCompRawMean !== null ? round2(compRawMean - orgCompRawMean) : null,
      stdDev: compRawStdDev !== null ? round2(compRawStdDev) : null,
      consensusLevel: classifyConsensus(compRawStdDev),
      band: classifyBand(compRawMean, ctx.scaleMin, ctx.scaleMax),
      responseCount: compValues.length,
      byRelation,
    };
  });

  // Behavior ranking (individual RATING questions)
  const questionRatingsMap = new Map<string, number[]>();
  for (const asgn of completedForEvaluatee) {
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
  const opportunityPool =
    scoredQuestions.length >= 6
      ? scoredQuestions.filter((q) => !strengthIds.has(q.questionId))
      : scoredQuestions.filter((q) => !strengthIds.has(q.questionId));

  const topOpportunities = [...opportunityPool]
    .sort(
      (a, b) =>
        a.mean - b.mean || (a.delta ?? 0) - (b.delta ?? 0) || a.questionId.localeCompare(b.questionId),
    )
    .slice(0, 3);

  // Deterministic PDI insights based on gaps, consensus polarization, and perspective divergence
  const developmentInsights: DevelopmentInsight[] = [];
  const scoredComps = competencies.filter(
    (c): c is IndividualCompetencyMetric & { mean: number } => c.mean !== null,
  );

  // 1. Top 2 largest development gaps (lowest mean / most negative delta)
  const gapCandidates = [...scoredComps].sort(
    (a, b) => a.mean - b.mean || (a.delta ?? 0) - (b.delta ?? 0) || a.displayOrder - b.displayOrder,
  );
  const priorityGaps = gapCandidates
    .filter((c) => c.band === 'PRIORITY' || c.band === 'DEVELOPING' || (c.delta !== null && c.delta < 0))
    .slice(0, 2);

  for (const gap of priorityGaps) {
    developmentInsights.push({
      code: 'PRIORITY_GAP',
      competencyId: gap.competencyId,
      competencyName: gap.name,
      metricValue: gap.mean,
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
      secondaryValue: pol.mean,
    });
  }

  // 3. Perspective divergence insights
  for (const alert of perspectiveAlerts.slice(0, 2)) {
    developmentInsights.push({
      code: alert.type === 'UPWARD_BIAS' ? 'PERSPECTIVE_UPWARD_BIAS' : 'PERSPECTIVE_HIDDEN_TALENT',
      competencyId: alert.competencyId,
      competencyName: alert.competencyName,
      metricValue: Math.abs(alert.delta),
      secondaryValue: alert.managerMean,
    });
  }

  // 4. If evaluatee is performing strongly across the board, recommend leveraging top strength
  if (developmentInsights.length === 0 && scoredComps.length > 0) {
    const strongest = [...scoredComps].sort((a, b) => b.mean - a.mean)[0];
    if (strongest) {
      developmentInsights.push({
        code: 'CONSOLIDATE_STRENGTH',
        competencyId: strongest.competencyId,
        competencyName: strongest.name,
        metricValue: strongest.mean,
        secondaryValue: strongest.delta,
      });
    }
  }

  // Anonymized qualitative feedback: strip author/timestamp and sort deterministically by hash
  const qualitativeFeedback: QualitativeFeedbackGroup[] = ctx.openQuestions.map((q) => {
    const rawComments: string[] = [];
    for (const asgn of completedForEvaluatee) {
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

  return {
    projectId: input.project.id,
    projectName: input.project.name,
    tenantName: input.tenantName,
    generatedAt: input.generatedAt,
    evaluatee: {
      id: evaluatee.id,
      name: evaluatee.name,
      email: evaluatee.email,
    },
    completedAssignments: completedForEvaluatee.length,
    totalAssignments: evaluateeAllAssignments.length,
    scaleMin: ctx.scaleMin,
    scaleMax: ctx.scaleMax,
    anonymityThreshold,
    anonymityApplied,
    overallMean: overallRawMean !== null ? round2(overallRawMean) : null,
    balancedMean: stats.balancedMean !== null ? round2(stats.balancedMean) : null,
    orgMean: orgRawMean !== null ? round2(orgRawMean) : null,
    orgDelta: overallRawMean !== null && orgRawMean !== null ? round2(overallRawMean - orgRawMean) : null,
    percentile,
    overallStdDev: overallRawStdDev !== null ? round2(overallRawStdDev) : null,
    consensusLevel: classifyConsensus(overallRawStdDev),
    overallBand: classifyBand(overallRawMean, ctx.scaleMin, ctx.scaleMax),
    relationGroups,
    competencies,
    perspectiveAlerts,
    topStrengths,
    topOpportunities,
    developmentInsights,
    qualitativeFeedback,
  };
}
