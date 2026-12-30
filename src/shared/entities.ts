import type {
  AssignmentRelationship,
  AssignmentStatus,
  ProjectStatus,
  QuestionType,
  UserRole,
} from './types';

/**
 * Pure domain entities (portable across D1/SQLite and PostgreSQL).
 * IDs are application-generated UUIDs; timestamps are Unix epoch milliseconds.
 */

export interface Tenant {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly brandingJson: string | null;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface User {
  readonly id: string;
  readonly tenantId: string;
  readonly email: string;
  readonly name: string;
  readonly phone: string | null;
  readonly role: UserRole;
  readonly passwordHash: string | null;
  readonly isActive: boolean;
  readonly isSuperadmin?: boolean;
  readonly whatsappOnly?: boolean;
  readonly department?: string | null;
  readonly position?: string | null;
  readonly employeeCode?: string | null;
  readonly gender?: string | null;
  readonly hireDate?: string | null;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface Competency {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string | null;
  readonly name: string;
  readonly description: string | null;
  readonly displayOrder: number;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface Behavior {
  readonly id: string;
  readonly tenantId: string;
  readonly competencyId: string;
  readonly name: string;
  readonly description: string | null;
  readonly sortOrder: number;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface Question {
  readonly id: string;
  readonly tenantId: string;
  readonly competencyId: string;
  readonly behaviorId: string | null;
  readonly prompt: string;
  readonly type: QuestionType;
  readonly scaleMin: number;
  readonly scaleMax: number;
  readonly targetScore: number | null;
  readonly isRequired: boolean;
  readonly displayOrder: number;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface Project {
  readonly id: string;
  readonly tenantId: string;
  readonly name: string;
  readonly description: string | null;
  readonly status: ProjectStatus;
  readonly weightsJson: string | null;
  readonly scaleLabelsJson: string | null;
  readonly benchmarkGroup?: string | null;
  readonly startsAt: number | null;
  readonly endsAt: number | null;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface Assignment {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly evaluatorId: string;
  readonly evaluateeId: string;
  readonly relationship: AssignmentRelationship;
  readonly status: AssignmentStatus;
  readonly completedAt: number | null;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface Answer {
  readonly id: string;
  readonly tenantId: string;
  readonly assignmentId: string;
  readonly questionId: string;
  readonly ratingValue: number | null;
  readonly textValue: string | null;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface MagicLinkToken {
  readonly id: string;
  readonly tenantId: string;
  readonly userId: string;
  readonly tokenHash: string;
  readonly expiresAt: number;
  readonly usedAt: number | null;
  readonly createdIpHash: string | null;
  readonly createdAt: number;
}

export interface Session {
  readonly id: string;
  readonly tenantId: string;
  readonly userId: string;
  readonly tokenHash: string;
  readonly expiresAt: number;
  readonly revokedAt: number | null;
  readonly userAgent: string | null;
  readonly activeTenantId?: string | null;
  readonly createdAt: number;
}

export interface AuditLog {
  readonly id: string;
  readonly tenantId: string | null;
  readonly actorUserId: string | null;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string | null;
  readonly metadataJson: string | null;
  readonly requestId: string | null;
  readonly createdAt: number;
}
