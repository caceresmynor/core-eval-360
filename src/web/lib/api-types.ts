import type {
  AssignmentRelationship,
  AssignmentStatus,
  BrandThemePalette,
  EvaluationScope,
  JohariClassification,
  PerspectiveWeights,
  ProjectStatus,
  QuestionnaireQuestionType,
  QuestionType,
  ScaleLabels,
  TenantBranding,
  UserRole,
  WeightedPerspectiveKey,
} from '../../shared/types';

export interface AuthUserDto {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: UserRole;
  readonly isSuperadmin?: boolean;
}

export interface AuthTenantDto {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly brandingJson: string | null;
  readonly branding?: TenantBranding;
}

export interface AuthMeResponse {
  readonly user: AuthUserDto;
  readonly tenant: AuthTenantDto;
  readonly isSuperadmin?: boolean;
  readonly activeTenantId?: string;
  readonly activeTenantName?: string;
}

export interface MagicLinkResponse {
  readonly message: string;
  readonly previewUrl?: string;
}

export interface DemoUsersResponse {
  readonly users: readonly AuthUserDto[];
}

export interface EvaluationQuestionDto {
  readonly id: string;
  readonly competencyId: string;
  readonly behaviorId?: string | null;
  readonly behaviorName?: string | null;
  readonly prompt: string;
  readonly type: QuestionType;
  readonly scaleMin: number;
  readonly scaleMax: number;
  readonly targetScore?: number | null;
  readonly isRequired: boolean;
  readonly displayOrder: number;
}

export interface EvaluationCompetencyDto {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly displayOrder: number;
  readonly questions: readonly EvaluationQuestionDto[];
}

export interface EvaluationAnswerDto {
  readonly questionId: string;
  readonly ratingValue: number | null;
  readonly textValue: string | null;
  readonly updatedAt: number;
}

export interface EvaluatorAssignmentDto {
  readonly id: string;
  readonly projectId: string;
  readonly evaluatee: AuthUserDto;
  readonly relationship: AssignmentRelationship;
  readonly status: AssignmentStatus;
  readonly completedAt: number | null;
  readonly progress: {
    readonly answeredCount: number;
    readonly totalQuestions: number;
    readonly requiredAnsweredCount: number;
    readonly requiredQuestions: number;
  };
  readonly answers: readonly EvaluationAnswerDto[];
}

export interface EvaluatorProjectDto {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly status: ProjectStatus;
  readonly scaleLabels?: ScaleLabels | null;
  readonly startsAt: number | null;
  readonly endsAt: number | null;
  readonly competencies?: readonly EvaluationCompetencyDto[];
  readonly assignments: readonly EvaluatorAssignmentDto[];
}

export interface EvaluatorPortalDto {
  readonly competencies: readonly EvaluationCompetencyDto[];
  readonly projects: readonly EvaluatorProjectDto[];
}

export interface DraftAnswerPayload {
  readonly questionId: string;
  readonly ratingValue?: number | null;
  readonly textValue?: string | null;
}

export interface SaveDraftResponse {
  readonly assignmentId: string;
  readonly savedCount: number;
  readonly answers: readonly EvaluationAnswerDto[];
}

export interface SubmitAssignmentResponse {
  readonly assignmentId: string;
  readonly status: 'COMPLETED';
  readonly completedAt: number;
}

export interface ProjectMetricsDto {
  readonly totalAssignments: number;
  readonly completedAssignments: number;
  readonly pendingAssignments: number;
  readonly completionRate: number;
}

export interface AdminProjectSummaryDto {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly status: ProjectStatus;
  readonly weights?: PerspectiveWeights;
  readonly scaleLabels?: ScaleLabels | null;
  readonly benchmarkGroup?: string | null;
  readonly startsAt: number | null;
  readonly endsAt: number | null;
  readonly createdAt: number;
  readonly metrics: ProjectMetricsDto;
}

export interface AdminProjectsResponse {
  readonly projects: readonly AdminProjectSummaryDto[];
}

export interface AdminAssignmentUserDto extends AuthUserDto {
  readonly phone?: string | null;
  readonly whatsappOnly?: boolean;
  readonly department?: string | null;
  readonly position?: string | null;
}

export interface AdminAssignmentItemDto {
  readonly id: string;
  readonly evaluator: AdminAssignmentUserDto;
  readonly evaluatee: AdminAssignmentUserDto;
  readonly relationship: AssignmentRelationship;
  readonly status: AssignmentStatus;
  readonly completedAt: number | null;
}

export interface AdminPendingEvaluatorDto {
  readonly evaluatorId: string;
  readonly evaluatorName: string;
  readonly evaluatorEmail: string;
  readonly evaluatorPhone: string | null;
  readonly whatsappOnly?: boolean;
  readonly department?: string | null;
  readonly pendingCount: number;
}

export interface AdminProjectDetailDto extends AdminProjectSummaryDto {
  readonly assignments: readonly AdminAssignmentItemDto[];
  readonly pendingEvaluators?: readonly AdminPendingEvaluatorDto[];
}

export type MailDeliveryStatusDto = 'sent' | 'preview' | 'failed';

export interface IssuedMagicLinkItemDto {
  readonly evaluatorId: string;
  readonly evaluatorName: string;
  readonly evaluatorEmail: string;
  readonly evaluatorPhone?: string | null;
  readonly whatsappOnly?: boolean;
  readonly pendingAssignments: number;
  readonly pendingCount?: number;
  readonly emailStatus?: MailDeliveryStatusDto;
  readonly errorReason?: string;
  readonly previewUrl?: string;
  readonly magicLinkUrl?: string;
  readonly whatsappUrl?: string;
}

export interface IssueProjectMagicLinksResponse {
  readonly projectId: string;
  readonly channel?: 'email' | 'whatsapp' | 'both';
  readonly isReminder?: boolean;
  readonly issuedCount: number;
  readonly sentCount?: number;
  readonly previewCount?: number;
  readonly failedCount?: number;
  readonly skippedWhatsappOnlyCount?: number;
  readonly mode: 'preview' | 'resend';
  readonly links?: readonly IssuedMagicLinkItemDto[];
}

export type ImportRowErrorCode =
  | 'INVALID_EMAIL'
  | 'INVALID_PHONE'
  | 'REQUIRED_FIELD'
  | 'INVALID_ROLE'
  | 'INVALID_RELATION_TYPE'
  | 'SELF_ASSIGNMENT_FORBIDDEN'
  | 'CROSS_TENANT_FORBIDDEN'
  | 'EMAIL_BELONGS_TO_OTHER_TENANT';

export interface ImportRowErrorDto {
  readonly row: number;
  readonly field: string;
  readonly code: ImportRowErrorCode;
  readonly message: string;
}

export interface ImportSummaryDto {
  readonly success: boolean;
  readonly totalRowsProcessed: number;
  readonly assignmentsCreated: number;
  readonly assignmentsSkipped: number;
  readonly usersCreated: number;
  readonly projectsCreated: number;
  readonly errors: readonly ImportRowErrorDto[];
}

export interface ImportUploadResult {
  readonly status: 200 | 207;
  readonly summary: ImportSummaryDto;
}

export interface EntitySeedCountDto {
  readonly created: number;
  readonly existing: number;
}

export interface SeedSummaryDto {
  readonly tenantSlug: string;
  readonly tenantId: string;
  readonly tenants: EntitySeedCountDto;
  readonly users: EntitySeedCountDto;
  readonly competencies: EntitySeedCountDto;
  readonly questions: EntitySeedCountDto;
  readonly projects: EntitySeedCountDto;
  readonly assignments: EntitySeedCountDto;
}

export interface ResetDemoResponseDto {
  readonly success: true;
  readonly reset: true;
  readonly tenantSlug: string;
}

export type AnonymityThresholdDto = 1 | 2 | 3;

export type ConsensusLevelDto = 'HIGH' | 'MODERATE' | 'POLARIZED';

export type PerformanceBandDto = 'OUTSTANDING' | 'SOLID' | 'DEVELOPING' | 'PRIORITY';

export type FavorabilityZoneDto = 'ABOVE_ZONE' | 'IN_ZONE' | 'BELOW_ZONE';

export interface CompetencyHistoricalBenchmarkDto {
  readonly historicalMean: number;
  readonly favorabilityMin: number;
  readonly favorabilityMax: number;
  readonly sampleEvaluatees: number;
  readonly sampleProjects: number;
  readonly zone: FavorabilityZoneDto | null;
}

export interface HistoricalBenchmarkSummaryDto {
  readonly benchmarkGroup: string;
  readonly historicalMean: number;
  readonly favorabilityMin: number;
  readonly favorabilityMax: number;
  readonly sampleEvaluatees: number;
  readonly sampleProjects: number;
  readonly zone: FavorabilityZoneDto | null;
}

export type PerspectiveAlertTypeDto = 'UPWARD_BIAS' | 'HIDDEN_TALENT';

export type DevelopmentInsightCodeDto =
  | 'PRIORITY_GAP'
  | 'CONSENSUS_POLARIZED'
  | 'PERSPECTIVE_UPWARD_BIAS'
  | 'PERSPECTIVE_HIDDEN_TALENT'
  | 'JOHARI_BLIND_SPOT'
  | 'JOHARI_HIDDEN_STRENGTH'
  | 'CONSOLIDATE_STRENGTH';

export interface OrgCompetencySummaryDto {
  readonly competencyId: string;
  readonly name: string;
  readonly description: string | null;
  readonly displayOrder: number;
  readonly mean: number | null;
  readonly stdDev: number | null;
  readonly consensusLevel: ConsensusLevelDto | null;
  readonly band: PerformanceBandDto | null;
  readonly responseCount: number;
  readonly historicalBenchmark?: CompetencyHistoricalBenchmarkDto | null;
}

export interface CompetencyHighlightDto {
  readonly competencyId: string;
  readonly name: string;
  readonly mean: number;
  readonly band: PerformanceBandDto;
}

export interface HeatmapCompetencyCellDto {
  readonly mean: number | null;
  readonly band: PerformanceBandDto | null;
  readonly count: number;
}

export interface HeatmapRowDto {
  readonly evaluateeId: string;
  readonly name: string;
  readonly email: string;
  readonly department?: string | null;
  readonly position?: string | null;
  readonly completedCount: number;
  readonly pendingCount: number;
  readonly overallMean: number | null;
  readonly weightedMean?: number | null;
  readonly balancedMean: number | null;
  readonly selfMean?: number | null;
  readonly evaluationScope?: EvaluationScope;
  readonly orgDelta: number | null;
  readonly overallBand: PerformanceBandDto | null;
  readonly scoresByCompetency: Readonly<Record<string, HeatmapCompetencyCellDto>>;
}

export interface ProjectAnalyticsReportDto {
  readonly projectId: string;
  readonly projectName: string;
  readonly projectStatus: ProjectStatus;
  readonly tenantName: string;
  readonly generatedAt: number;
  readonly anonymityThreshold: AnonymityThresholdDto;
  readonly configuredWeights?: PerspectiveWeights;
  readonly benchmarkGroup?: string | null;
  readonly historicalBenchmark?: HistoricalBenchmarkSummaryDto | null;
  readonly activeDepartment?: string | null;
  readonly availableDepartments?: readonly string[];
  readonly participationRate: number;
  readonly completedAssignments: number;
  readonly totalAssignments: number;
  readonly evaluatedCount: number;
  readonly totalEvaluatees: number;
  readonly orgOverallMean: number | null;
  readonly orgStdDev: number | null;
  readonly orgConsensusLevel: ConsensusLevelDto | null;
  readonly scaleMin: number;
  readonly scaleMax: number;
  readonly competencySummary: readonly OrgCompetencySummaryDto[];
  readonly strongestCompetency: CompetencyHighlightDto | null;
  readonly priorityCompetency: CompetencyHighlightDto | null;
  readonly heatmap: readonly HeatmapRowDto[];
}

export interface RelationGroupSummaryDto {
  readonly relation: AssignmentRelationship;
  readonly evaluatorCount: number;
  readonly mean: number | null;
}

export interface CompetencyRelationScoreDto {
  readonly relation: AssignmentRelationship;
  readonly mean: number;
  readonly count: number;
}

export interface BehaviorMetricDto {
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
  readonly byRelation: readonly CompetencyRelationScoreDto[];
}

export interface IndividualCompetencyMetricDto {
  readonly competencyId: string;
  readonly name: string;
  readonly description: string | null;
  readonly displayOrder: number;
  readonly mean: number | null;
  readonly weightedMean?: number | null;
  readonly selfMean?: number | null;
  readonly orgMean: number | null;
  readonly delta: number | null;
  readonly stdDev: number | null;
  readonly consensusLevel: ConsensusLevelDto | null;
  readonly band: PerformanceBandDto | null;
  readonly targetScore?: number | null;
  readonly deltaVsTarget?: number | null;
  readonly historicalBenchmark?: CompetencyHistoricalBenchmarkDto | null;
  readonly responseCount: number;
  readonly byRelation: readonly CompetencyRelationScoreDto[];
  readonly behaviorMetrics?: readonly BehaviorMetricDto[];
}

export interface JohariInsightDto {
  readonly competencyId: string;
  readonly competencyName: string;
  readonly selfMean: number;
  readonly othersMean: number;
  readonly delta: number;
  readonly classification: JohariClassification;
}

export interface PerspectiveAlertDto {
  readonly type: PerspectiveAlertTypeDto;
  readonly competencyId: string;
  readonly competencyName: string;
  readonly managerMean: number;
  readonly teamMean: number;
  readonly delta: number;
}

export interface BehaviorRankingItemDto {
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

export interface DevelopmentInsightDto {
  readonly code: DevelopmentInsightCodeDto;
  readonly competencyId: string;
  readonly competencyName: string;
  readonly metricValue: number;
  readonly secondaryValue: number | null;
}

export interface QualitativeFeedbackGroupDto {
  readonly questionId: string;
  readonly competencyName: string;
  readonly prompt: string;
  readonly comments: readonly string[];
}

export interface IndividualAnalyticsReportDto {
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
  readonly scaleLabels?: ScaleLabels | null;
  readonly benchmarkGroup?: string | null;
  readonly historicalBenchmark?: HistoricalBenchmarkSummaryDto | null;
  readonly anonymityThreshold: AnonymityThresholdDto;
  readonly anonymityApplied: boolean;
  readonly configuredWeights?: PerspectiveWeights;
  readonly effectiveWeights?: PerspectiveWeights;
  readonly evaluationScope?: EvaluationScope;
  readonly missingPerspectives?: readonly WeightedPerspectiveKey[];
  readonly overallMean: number | null;
  readonly weightedMean?: number | null;
  readonly balancedMean: number | null;
  readonly selfMean?: number | null;
  readonly selfVsOthersDelta?: number | null;
  readonly orgMean: number | null;
  readonly orgDelta: number | null;
  readonly percentile: number | null;
  readonly overallStdDev: number | null;
  readonly consensusLevel: ConsensusLevelDto | null;
  readonly overallBand: PerformanceBandDto | null;
  readonly relationGroups: readonly RelationGroupSummaryDto[];
  readonly competencies: readonly IndividualCompetencyMetricDto[];
  readonly behaviorMetrics?: readonly BehaviorMetricDto[];
  readonly johariInsights?: readonly JohariInsightDto[];
  readonly perspectiveAlerts: readonly PerspectiveAlertDto[];
  readonly topStrengths: readonly BehaviorRankingItemDto[];
  readonly topOpportunities: readonly BehaviorRankingItemDto[];
  readonly developmentInsights: readonly DevelopmentInsightDto[];
  readonly qualitativeFeedback: readonly QualitativeFeedbackGroupDto[];
}

export interface CreateAdminProjectPayload {
  readonly name: string;
  readonly description?: string | null;
  readonly status?: 'DRAFT' | 'ACTIVE';
  readonly loadStandardTemplate?: boolean;
  readonly weights?: PerspectiveWeights;
  readonly scaleLabels?: ScaleLabels | null;
  readonly benchmarkGroup?: string | null;
}

export interface CreateAdminProjectResponse {
  readonly project: {
    readonly id: string;
    readonly name: string;
    readonly description: string | null;
    readonly status: ProjectStatus;
    readonly weights?: PerspectiveWeights;
    readonly scaleLabels?: ScaleLabels | null;
    readonly benchmarkGroup?: string | null;
    readonly createdAt: number;
  };
  readonly templateLoaded: {
    readonly competenciesCreated: number;
    readonly behaviorsCreated?: number;
    readonly questionsCreated: number;
  };
}

export interface CloneAdminProjectPayload {
  readonly name: string;
  readonly description?: string | null;
  readonly status?: 'DRAFT' | 'ACTIVE';
}

export interface CloneAdminProjectResponse {
  readonly project: {
    readonly id: string;
    readonly name: string;
    readonly description: string | null;
    readonly status: ProjectStatus;
    readonly weights?: PerspectiveWeights;
    readonly scaleLabels?: ScaleLabels | null;
    readonly benchmarkGroup?: string | null;
    readonly createdAt: number;
  };
  readonly cloned: {
    readonly sourceProjectId: string;
    readonly competenciesCloned: number;
    readonly behaviorsCloned: number;
    readonly questionsCloned: number;
  };
}

export interface UpdateAdminProjectPayload {
  readonly name?: string;
  readonly description?: string | null;
  readonly status?: ProjectStatus;
  readonly weights?: PerspectiveWeights;
  readonly scaleLabels?: ScaleLabels | null;
  readonly benchmarkGroup?: string | null;
}

export interface UpdateAdminProjectResponse {
  readonly project: {
    readonly id: string;
    readonly name: string;
    readonly description: string | null;
    readonly status: ProjectStatus;
    readonly weights?: PerspectiveWeights;
    readonly scaleLabels?: ScaleLabels | null;
    readonly benchmarkGroup?: string | null;
  };
}

export interface QuestionnaireBehaviorDto {
  readonly id: string;
  readonly competencyId: string;
  readonly name: string;
  readonly description: string | null;
  readonly sortOrder: number;
  readonly questionCount: number;
  readonly answerCount: number;
  readonly hasAnswers: boolean;
}

export interface QuestionnaireQuestionDto {
  readonly id: string;
  readonly competencyId: string;
  readonly behaviorId: string | null;
  readonly prompt: string;
  readonly type: QuestionnaireQuestionType;
  readonly storageType: QuestionType;
  readonly scaleMin: number;
  readonly scaleMax: number;
  readonly targetScore: number | null;
  readonly required: boolean;
  readonly sortOrder: number;
  readonly answerCount: number;
  readonly hasAnswers: boolean;
}

export interface QuestionnaireCompetencyDto {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly sortOrder: number;
  readonly answerCount: number;
  readonly hasAnswers: boolean;
  readonly behaviors: readonly QuestionnaireBehaviorDto[];
  readonly questions: readonly QuestionnaireQuestionDto[];
}

export interface ProjectQuestionnaireResponse {
  readonly project: {
    readonly id: string;
    readonly name: string;
    readonly description: string | null;
    readonly status: ProjectStatus;
    readonly scaleLabels?: ScaleLabels | null;
  };
  readonly competencies: readonly QuestionnaireCompetencyDto[];
  readonly totalCompetencies: number;
  readonly totalBehaviors: number;
  readonly totalQuestions: number;
}

export interface CreateCompetencyPayload {
  readonly name: string;
  readonly description?: string | null;
  readonly sortOrder?: number;
}

export interface UpdateCompetencyPayload {
  readonly name?: string;
  readonly description?: string | null;
  readonly sortOrder?: number;
}

export interface CreateBehaviorPayload {
  readonly name: string;
  readonly description?: string | null;
  readonly sortOrder?: number;
}

export interface UpdateBehaviorPayload {
  readonly name?: string;
  readonly description?: string | null;
  readonly sortOrder?: number;
}

export interface CreateQuestionPayload {
  readonly prompt: string;
  readonly type: QuestionnaireQuestionType;
  readonly scaleMin?: number;
  readonly scaleMax?: number;
  readonly behaviorId?: string | null;
  readonly targetScore?: number | null;
  readonly required?: boolean;
  readonly sortOrder?: number;
}

export interface UpdateQuestionPayload {
  readonly prompt?: string;
  readonly type?: QuestionnaireQuestionType;
  readonly scaleMin?: number;
  readonly scaleMax?: number;
  readonly behaviorId?: string | null;
  readonly targetScore?: number | null;
  readonly required?: boolean;
  readonly sortOrder?: number;
}

export interface TenantBrandingResponse {
  readonly branding: TenantBranding;
}

export interface UpdateTenantBrandingPayload {
  readonly organizationName: string;
  readonly subtitle: string;
  readonly badgeText: string;
  readonly themePalette: BrandThemePalette;
}

export interface ConsultancyTenantSummaryDto {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly branding: TenantBranding;
  readonly isActiveTenant: boolean;
  readonly createdAt: number;
  readonly metrics: {
    readonly projectCount: number;
    readonly userCount: number;
    readonly totalAssignments: number;
    readonly completedAssignments: number;
    readonly completionRate: number;
  };
}

export interface ConsultancyTenantsResponse {
  readonly tenants: readonly ConsultancyTenantSummaryDto[];
  readonly activeTenantId: string;
}

export interface CreateConsultancyTenantPayload {
  readonly name: string;
  readonly subtitle?: string;
  readonly badgeText?: string;
  readonly themePalette?: BrandThemePalette;
  readonly cloneFromProjectId?: string;
  readonly initialProjectName?: string;
}

export interface CreateConsultancyTenantResponse {
  readonly tenant: AuthTenantDto;
  readonly clonedProject: CloneAdminProjectResponse | null;
}

export interface SwitchConsultancyTenantResponse {
  readonly activeTenantId: string;
  readonly activeTenantName: string;
  readonly tenant: AuthTenantDto;
}

export interface CloneProjectToTenantPayload {
  readonly targetTenantId: string;
  readonly name: string;
  readonly description?: string | null;
  readonly status?: 'DRAFT' | 'ACTIVE';
}
