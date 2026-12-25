import type {
  AssignmentRelationship,
  AssignmentStatus,
  ProjectStatus,
  QuestionType,
  UserRole,
} from '../../shared/types';

export interface AuthUserDto {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: UserRole;
}

export interface AuthTenantDto {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly brandingJson: string | null;
}

export interface AuthMeResponse {
  readonly user: AuthUserDto;
  readonly tenant: AuthTenantDto;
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
  readonly prompt: string;
  readonly type: QuestionType;
  readonly scaleMin: number;
  readonly scaleMax: number;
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
  readonly startsAt: number | null;
  readonly endsAt: number | null;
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
  readonly mode: 'preview' | 'resend';
  readonly links?: readonly IssuedMagicLinkItemDto[];
}

export type ImportRowErrorCode =
  | 'INVALID_EMAIL'
  | 'INVALID_PHONE'
  | 'REQUIRED_FIELD'
  | 'INVALID_ROLE'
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
