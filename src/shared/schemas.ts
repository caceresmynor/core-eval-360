import { z } from 'zod';

import {
  ASSIGNMENT_RELATIONSHIPS,
  ASSIGNMENT_STATUSES,
  BRAND_THEME_PALETTES,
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
  .refine(
    (data) => {
      const rel = data.relationship ?? 'PEER';
      return rel === 'SELF' ? data.evaluatorId === data.evaluateeId : data.evaluatorId !== data.evaluateeId;
    },
    {
      error:
        'Self-assignment is only allowed when relationship is SELF (and SELF requires evaluatorId === evaluateeId).',
      path: ['evaluateeId'],
    },
  );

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
  evaluatorIds: z.array(z.string().trim().min(1).max(128)).min(1).max(500).optional(),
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
  RelationType: z.string().max(64).optional(),
  Department: z.string().max(120).optional(),
  Position: z.string().max(120).optional(),
  EvaluateeDepartment: z.string().max(120).optional(),
  EvaluateePosition: z.string().max(120).optional(),
  EmployeeCode: z.string().max(64).optional(),
  Gender: z.string().max(32).optional(),
  HireDate: z.string().max(32).optional(),
});

export const importRowsBodySchema = z.strictObject({
  rows: z.array(importRowInputSchema).min(1).max(1_000),
});

export const reportQuerySchema = z.object({
  anonymityThreshold: z
    .union([z.literal('1'), z.literal('2'), z.literal('3')])
    .optional()
    .transform((value): 1 | 2 | 3 => (value ? (Number(value) as 1 | 2 | 3) : 3)),
  department: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
});

export const perspectiveWeightsSchema = z
  .strictObject({
    MANAGER: z.number().min(0).max(100),
    DIRECT_REPORT: z.number().min(0).max(100),
    PEER: z.number().min(0).max(100),
  })
  .refine((w) => Math.abs(w.MANAGER + w.DIRECT_REPORT + w.PEER - 100) <= 0.01, {
    error: 'Los pesos de Jefe, Colaboradores y Pares deben sumar exactamente 100%.',
  });

export const brandThemePaletteSchema = z.enum(BRAND_THEME_PALETTES);

export const updateTenantBrandingBodySchema = z.strictObject({
  organizationName: z.string().trim().min(2).max(80),
  subtitle: z.string().trim().min(2).max(80),
  badgeText: z
    .string()
    .trim()
    .min(1)
    .max(4)
    .regex(/^[A-Za-z0-9]+$/, {
      error: 'La insignia debe contener solo letras o números (1 a 4 caracteres).',
    }),
  themePalette: brandThemePaletteSchema,
});

export const scaleLabelsSchema = z
  .record(z.string().regex(/^[1-7]$/), z.string().trim().min(1).max(48))
  .refine((labels) => Object.keys(labels).length > 0, {
    error: 'Debes definir al menos una etiqueta de escala o enviar null para limpiar.',
  });

export const benchmarkGroupSchema = z
  .string()
  .trim()
  .max(80)
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null));

export const adminCreateProjectBodySchema = z.strictObject({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1_000).nullable().optional(),
  status: z.enum(['DRAFT', 'ACTIVE']).optional(),
  loadStandardTemplate: z.boolean().optional(),
  weights: perspectiveWeightsSchema.optional(),
  scaleLabels: scaleLabelsSchema.nullable().optional(),
  benchmarkGroup: benchmarkGroupSchema.optional(),
});

export const adminUpdateProjectBodySchema = z
  .strictObject({
    name: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().max(1_000).nullable().optional(),
    status: projectStatusSchema.optional(),
    weights: perspectiveWeightsSchema.optional(),
    scaleLabels: scaleLabelsSchema.nullable().optional(),
    benchmarkGroup: benchmarkGroupSchema.optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.description !== undefined ||
      data.status !== undefined ||
      data.weights !== undefined ||
      data.scaleLabels !== undefined ||
      data.benchmarkGroup !== undefined,
    {
      error: 'Debes enviar al menos un campo para actualizar el proyecto.',
    },
  );

export const adminCloneProjectBodySchema = z.strictObject({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1_000).nullable().optional(),
  status: z.enum(['DRAFT', 'ACTIVE']).optional(),
});

export const consultancyCreateTenantBodySchema = z.strictObject({
  name: z.string().trim().min(2).max(80),
  subtitle: z.string().trim().min(2).max(80).optional(),
  badgeText: z
    .string()
    .trim()
    .min(1)
    .max(4)
    .regex(/^[A-Za-z0-9]+$/, {
      error: 'La insignia debe contener solo letras o números (1 a 4 caracteres).',
    })
    .optional(),
  themePalette: brandThemePaletteSchema.optional(),
  cloneFromProjectId: z.string().trim().min(1).max(128).optional(),
  initialProjectName: z.string().trim().min(2).max(160).optional(),
});

export const consultancySwitchTenantBodySchema = z.strictObject({
  tenantId: z.string().trim().min(1).max(128),
});

export const consultancyCloneToTenantBodySchema = z.strictObject({
  targetTenantId: z.string().trim().min(1).max(128),
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1_000).nullable().optional(),
  status: z.enum(['DRAFT', 'ACTIVE']).optional(),
});

export const adminCreateCompetencyBodySchema = z.strictObject({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).nullable().optional(),
  sortOrder: z.number().int().nonnegative().max(1_000).optional(),
});

export const adminUpdateCompetencyBodySchema = z
  .strictObject({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(500).nullable().optional(),
    sortOrder: z.number().int().nonnegative().max(1_000).optional(),
  })
  .refine(
    (data) => data.name !== undefined || data.description !== undefined || data.sortOrder !== undefined,
    { error: 'Debes enviar al menos un campo para actualizar la competencia.' },
  );

export const adminCreateBehaviorBodySchema = z.strictObject({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(500).nullable().optional(),
  sortOrder: z.number().int().nonnegative().max(1_000).optional(),
});

export const adminUpdateBehaviorBodySchema = z
  .strictObject({
    name: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().max(500).nullable().optional(),
    sortOrder: z.number().int().nonnegative().max(1_000).optional(),
  })
  .refine(
    (data) => data.name !== undefined || data.description !== undefined || data.sortOrder !== undefined,
    { error: 'Debes enviar al menos un campo para actualizar el comportamiento.' },
  );

export const questionnaireQuestionTypeSchema = z
  .enum(['SCALE', 'TEXT', 'RATING', 'OPEN'])
  .transform((value): 'SCALE' | 'TEXT' => {
    if (value === 'RATING' || value === 'SCALE') return 'SCALE';
    return 'TEXT';
  });

export const adminCreateQuestionBodySchema = z
  .strictObject({
    prompt: z.string().trim().min(5).max(500),
    type: questionnaireQuestionTypeSchema,
    scaleMin: z.number().int().min(1).max(7).optional(),
    scaleMax: z.number().int().min(1).max(7).optional(),
    behaviorId: z.string().trim().min(1).max(128).nullable().optional(),
    targetScore: z.number().min(1).max(7).nullable().optional(),
    required: z.boolean().optional(),
    sortOrder: z.number().int().nonnegative().max(1_000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'SCALE') {
      const min = data.scaleMin ?? 1;
      const max = data.scaleMax ?? 7;
      if (min !== 1 || (max !== 5 && max !== 7)) {
        ctx.addIssue({
          code: 'custom',
          path: ['scaleMax'],
          message: 'Las preguntas de escala deben usar rango 1–5 o 1–7.',
        });
      }
      if (data.targetScore !== undefined && data.targetScore !== null) {
        if (data.targetScore < min || data.targetScore > max) {
          ctx.addIssue({
            code: 'custom',
            path: ['targetScore'],
            message: `El nivel mínimo esperado debe estar entre ${String(min)} y ${String(max)}.`,
          });
        }
      }
    }
  });

export const adminUpdateQuestionBodySchema = z
  .strictObject({
    prompt: z.string().trim().min(5).max(500).optional(),
    type: questionnaireQuestionTypeSchema.optional(),
    scaleMin: z.number().int().min(1).max(7).optional(),
    scaleMax: z.number().int().min(1).max(7).optional(),
    behaviorId: z.string().trim().min(1).max(128).nullable().optional(),
    targetScore: z.number().min(1).max(7).nullable().optional(),
    required: z.boolean().optional(),
    sortOrder: z.number().int().nonnegative().max(1_000).optional(),
  })
  .refine(
    (data) =>
      data.prompt !== undefined ||
      data.type !== undefined ||
      data.scaleMin !== undefined ||
      data.scaleMax !== undefined ||
      data.behaviorId !== undefined ||
      data.targetScore !== undefined ||
      data.required !== undefined ||
      data.sortOrder !== undefined,
    { error: 'Debes enviar al menos un campo para actualizar la pregunta.' },
  );
