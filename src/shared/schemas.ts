import { z } from 'zod';

import {
  ASSIGNMENT_RELATIONSHIPS,
  ASSIGNMENT_STATUSES,
  PROJECT_STATUSES,
  QUESTION_TYPES,
  RATING_SCALE,
  USER_ROLES,
} from './constants';

/**
 * Shared Zod validation schemas for API boundaries and infrastructure adapters.
 * NOTE: `src/domain/` must never import this file (domain stays framework-free).
 */

export const uuidSchema = z.uuid();
export const unixMsSchema = z.number().int().nonnegative();
export const emailSchema = z
  .email()
  .trim()
  .transform((value) => value.toLowerCase());
export const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(64)
  .regex(/^[a-z0-9-]+$/)
  .refine((value) => !value.startsWith('-') && !value.endsWith('-') && !value.includes('--'), {
    error: 'Slug must not start/end with hyphen or contain consecutive hyphens.',
  });

export const userRoleSchema = z.enum(USER_ROLES);
export const questionTypeSchema = z.enum(QUESTION_TYPES);
export const projectStatusSchema = z.enum(PROJECT_STATUSES);
export const assignmentRelationshipSchema = z.enum(ASSIGNMENT_RELATIONSHIPS);
export const assignmentStatusSchema = z.enum(ASSIGNMENT_STATUSES);

export const createTenantInputSchema = z.strictObject({
  name: z.string().trim().min(2).max(120),
  slug: slugSchema,
  brandingJson: z.string().max(16_384).nullable().optional(),
});

export const createUserInputSchema = z.strictObject({
  email: emailSchema,
  name: z.string().trim().min(1).max(120),
  role: userRoleSchema,
  passwordHash: z.string().max(255).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const createCompetencyInputSchema = z.strictObject({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).nullable().optional(),
  displayOrder: z.number().int().nonnegative().optional(),
});

export const createQuestionInputSchema = z.strictObject({
  competencyId: uuidSchema,
  prompt: z.string().trim().min(5).max(500),
  type: questionTypeSchema,
  scaleMin: z.number().int().min(RATING_SCALE.min).max(RATING_SCALE.max).optional(),
  scaleMax: z.number().int().min(RATING_SCALE.min).max(RATING_SCALE.max).optional(),
  isRequired: z.boolean().optional(),
  displayOrder: z.number().int().nonnegative().optional(),
});

export const createProjectInputSchema = z.strictObject({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1_000).nullable().optional(),
  status: projectStatusSchema.optional(),
  startsAt: unixMsSchema.nullable().optional(),
  endsAt: unixMsSchema.nullable().optional(),
});

export const createAssignmentInputSchema = z
  .strictObject({
    projectId: uuidSchema,
    evaluatorId: uuidSchema,
    evaluateeId: uuidSchema,
    relationship: assignmentRelationshipSchema.optional(),
    status: assignmentStatusSchema.optional(),
  })
  .refine((data) => data.evaluatorId !== data.evaluateeId, {
    error: 'Self-assignment is not allowed (evaluatorId must differ from evaluateeId).',
    path: ['evaluateeId'],
  });

export const upsertAnswerInputSchema = z.strictObject({
  assignmentId: uuidSchema,
  questionId: uuidSchema,
  ratingValue: z.number().int().min(RATING_SCALE.min).max(RATING_SCALE.max).nullable().optional(),
  textValue: z.string().trim().max(2_000).nullable().optional(),
});

export const requestMagicLinkBodySchema = z.strictObject({
  email: emailSchema,
});

export const verifyMagicLinkBodySchema = z.strictObject({
  token: z.string().trim().min(16).max(256),
});

export const loginWithPasswordBodySchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(8).max(256),
});

export const draftAnswerItemSchema = z.strictObject({
  questionId: z.string().trim().min(1).max(128),
  ratingValue: z.number().int().min(RATING_SCALE.min).max(RATING_SCALE.max).nullable().optional(),
  textValue: z.string().max(2_000).nullable().optional(),
});

export const saveDraftAnswersBodySchema = z.strictObject({
  answers: z.array(draftAnswerItemSchema).min(1).max(200),
});

export const issueProjectMagicLinksBodySchema = z.strictObject({
  evaluatorId: z.string().trim().min(1).max(128).optional(),
  channel: z.enum(['email', 'whatsapp', 'both']).optional(),
  isReminder: z.boolean().optional(),
});

export const importRowInputSchema = z.strictObject({
  row: z.number().int().positive().optional(),
  EvaluatorEmail: z.string().max(320).optional(),
  EvaluatorName: z.string().max(160).optional(),
  EvaluateeEmail: z.string().max(320).optional(),
  EvaluateeName: z.string().max(160).optional(),
  ProjectName: z.string().max(200).optional(),
  TenantName: z.string().max(200).optional(),
  Role: z.string().max(64).optional(),
  EvaluatorPhone: z.string().max(64).optional(),
  EvaluateePhone: z.string().max(64).optional(),
});

export const importRowsBodySchema = z.strictObject({
  rows: z.array(importRowInputSchema).min(1).max(1_000),
});

export const reportQuerySchema = z.object({
  anonymityThreshold: z
    .union([z.literal('1'), z.literal('2'), z.literal('3')])
    .optional()
    .transform((value): 1 | 2 | 3 => (value ? (Number(value) as 1 | 2 | 3) : 3)),
});
