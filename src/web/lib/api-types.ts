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
