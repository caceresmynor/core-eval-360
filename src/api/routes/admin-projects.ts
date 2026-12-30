import type { Context } from 'hono';
import { Hono } from 'hono';
import type { z } from 'zod';

import { ConflictError, ValidationError } from '../../domain/errors';
import { successEnvelope } from '../../shared/envelope';
import {
  adminCloneProjectBodySchema,
  adminCreateBehaviorBodySchema,
  adminCreateCompetencyBodySchema,
  adminCreateProjectBodySchema,
  adminCreateQuestionBodySchema,
  adminUpdateBehaviorBodySchema,
  adminUpdateCompetencyBodySchema,
  adminUpdateProjectBodySchema,
  adminUpdateQuestionBodySchema,
  issueProjectMagicLinksBodySchema,
  reportQuerySchema,
  updateTenantBrandingBodySchema,
} from '../../shared/schemas';
import { getVerifiedAuth, requireAuth, requireRole, resolveBaseUrl } from '../middleware/auth';
import type { AppEnv } from '../types';

async function parseJsonBody<T>(c: Context<AppEnv>, schema: z.ZodType<T>): Promise<T> {
  const raw: unknown = await c.req.json();
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new ValidationError('Los datos enviados no son válidos.', {
      issues: parsed.error.issues.map((i) => ({
        path: i.path.join('.') || '(root)',
        message: i.message,
      })),
    });
  }
  return parsed.data;
}

/**
 * Admin Panel endpoints (BACK-03 / REP-01 / CFG-01), protected by default-deny RBAC:
 * - GET    /api/admin/projects                                  (ADMIN, MANAGER)
 * - POST   /api/admin/projects                                  (ADMIN only)
 * - GET    /api/admin/projects/:id                              (ADMIN, MANAGER)
 * - PATCH  /api/admin/projects/:id                              (ADMIN only)
 * - POST   /api/admin/projects/:id/magic-links                  (ADMIN only)
 * - GET    /api/admin/projects/:id/export                       (ADMIN, MANAGER)
 * - GET    /api/admin/projects/:id/reports                      (ADMIN only)
 * - GET    /api/admin/projects/:id/reports/evaluatees/:evalId   (ADMIN only)
 * - GET    /api/admin/projects/:id/questionnaire                (ADMIN only)
 * - POST   /api/admin/projects/:id/competencies                 (ADMIN only)
 * - PATCH  /api/admin/projects/:id/competencies/:competencyId   (ADMIN only)
 * - DELETE /api/admin/projects/:id/competencies/:competencyId   (ADMIN only)
 * - POST   /api/admin/projects/:id/competencies/:compId/questions (ADMIN only)
 * - PATCH  /api/admin/projects/:id/questions/:questionId        (ADMIN only)
 * - DELETE /api/admin/projects/:id/questions/:questionId        (ADMIN only)
 * - GET    /api/admin/branding                                  (ADMIN only)
 * - PATCH  /api/admin/branding                                  (ADMIN only)
 */
export function adminProjectRoutes() {
  const router = new Hono<AppEnv>();

  router.get('/admin/projects', requireAuth(), requireRole('ADMIN', 'MANAGER'), async (c) => {
    const { tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const projects = await persistence.adminProjectService.listProjects(tenantId);
    return c.json(successEnvelope({ projects }, c.var.requestId), 200);
  });

  router.post('/admin/projects', requireAuth(), requireRole('ADMIN'), async (c) => {
    const { user, tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const body = await parseJsonBody(c, adminCreateProjectBodySchema);
    const result = await persistence.questionnaireService.createProject(
      tenantId,
      user.id,
      body,
      c.var.requestId,
    );
    return c.json(successEnvelope(result, c.var.requestId), 201);
  });

  router.get('/admin/projects/:id', requireAuth(), requireRole('ADMIN', 'MANAGER'), async (c) => {
    const { tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const projectId = c.req.param('id').trim();
    if (!projectId) throw new ValidationError('Identificador de proyecto inválido.');

    const project = await persistence.adminProjectService.getProjectDetail(tenantId, projectId);
    return c.json(successEnvelope(project, c.var.requestId), 200);
  });

  router.patch('/admin/projects/:id', requireAuth(), requireRole('ADMIN'), async (c) => {
    const { user, tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const projectId = c.req.param('id').trim();
    if (!projectId) throw new ValidationError('Identificador de proyecto inválido.');

    const body = await parseJsonBody(c, adminUpdateProjectBodySchema);
    const project = await persistence.questionnaireService.updateProject(
      tenantId,
      user.id,
      projectId,
      body,
      c.var.requestId,
    );
    return c.json(successEnvelope({ project }, c.var.requestId), 200);
  });

  router.post('/admin/projects/:id/clone', requireAuth(), requireRole('ADMIN'), async (c) => {
    const { user, tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const projectId = c.req.param('id').trim();
    if (!projectId) throw new ValidationError('Identificador de proyecto inválido.');

    const body = await parseJsonBody(c, adminCloneProjectBodySchema);
    const result = await persistence.questionnaireService.cloneProject(
      tenantId,
      user.id,
      projectId,
      body,
      c.var.requestId,
    );
    return c.json(successEnvelope(result, c.var.requestId), 201);
  });

  const handleIssueMagicLinks = async (c: Context<AppEnv>, defaultReminder: boolean) => {
    const { user, tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const projectId = (c.req.param('id') ?? '').trim();
    if (!projectId) throw new ValidationError('Identificador de proyecto inválido.');

    let evaluatorId: string | undefined;
    let evaluatorIds: readonly string[] | undefined;
    let channel: 'email' | 'whatsapp' | 'both' | undefined;
    let isReminder: boolean | undefined = defaultReminder ? true : undefined;
    const contentLength = c.req.header('content-length');
    const contentType = c.req.header('content-type') ?? '';
    if (contentType.includes('application/json') && contentLength !== '0') {
      const text = await c.req.text();
      if (text.trim().length > 0) {
        const raw: unknown = JSON.parse(text);
        const parsed = issueProjectMagicLinksBodySchema.safeParse(raw);
        if (!parsed.success) {
          throw new ValidationError('Los parámetros enviados no son válidos.', {
            issues: parsed.error.issues.map((i) => ({
              path: i.path.join('.') || '(root)',
              message: i.message,
            })),
          });
        }
        evaluatorId = parsed.data.evaluatorId;
        evaluatorIds = parsed.data.evaluatorIds;
        channel = parsed.data.channel;
        if (parsed.data.isReminder !== undefined) {
          isReminder = parsed.data.isReminder;
        }
      }
    }

    const result = await persistence.adminProjectService.issueProjectMagicLinks(
      tenantId,
      user.id,
      projectId,
      {
        evaluatorId,
        evaluatorIds,
        channel,
        isReminder,
        baseUrl: resolveBaseUrl(c),
        requestId: c.var.requestId,
      },
    );

    return c.json(successEnvelope(result, c.var.requestId), 200);
  };

  router.post('/admin/projects/:id/magic-links', requireAuth(), requireRole('ADMIN'), (c) =>
    handleIssueMagicLinks(c, false),
  );

  router.post('/admin/projects/:id/remind-pending', requireAuth(), requireRole('ADMIN'), (c) =>
    handleIssueMagicLinks(c, true),
  );

  router.get('/admin/projects/:id/export', requireAuth(), requireRole('ADMIN', 'MANAGER'), async (c) => {
    const { user, tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const projectId = c.req.param('id').trim();
    if (!projectId) throw new ValidationError('Identificador de proyecto inválido.');

    const format = (c.req.query('format') ?? 'xlsx').trim().toLowerCase();
    if (format !== 'xlsx' && format !== 'json') {
      throw new ValidationError('Parámetro "format" inválido. Valores permitidos: xlsx, json.');
    }

    if (format === 'json') {
      const result = await persistence.exportService.exportProjectJson(
        tenantId,
        user.id,
        projectId,
        c.var.requestId,
      );
      return c.json(successEnvelope(result, c.var.requestId), 200);
    }

    const exported = await persistence.exportService.exportProjectXlsx(
      tenantId,
      user.id,
      projectId,
      c.var.requestId,
    );

    const body = new Uint8Array(exported.bytes).buffer;
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${exported.filename}"`,
        'Content-Length': String(exported.bytes.byteLength),
      },
    });
  });

  const handleProjectReport = async (c: Context<AppEnv>) => {
    const { user, tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const projectId = (c.req.param('id') ?? '').trim();
    if (!projectId) throw new ValidationError('Identificador de proyecto inválido.');

    const parsedQuery = reportQuerySchema.safeParse({
      anonymityThreshold: c.req.query('anonymityThreshold'),
      department: c.req.query('department'),
    });
    if (!parsedQuery.success) {
      throw new ValidationError('Parámetros de consulta de reporte inválidos.');
    }

    const report = await persistence.reportService.getProjectReport(
      tenantId,
      user.id,
      projectId,
      parsedQuery.data.anonymityThreshold,
      c.var.requestId,
      parsedQuery.data.department,
    );

    return c.json(successEnvelope(report, c.var.requestId), 200);
  };

  router.get('/admin/projects/:id/reports', requireAuth(), requireRole('ADMIN'), handleProjectReport);
  router.get('/admin/projects/:id/reports/summary', requireAuth(), requireRole('ADMIN'), handleProjectReport);

  router.get(
    '/admin/projects/:id/reports/evaluatees/:evaluateeId',
    requireAuth(),
    requireRole('ADMIN'),
    async (c) => {
      const { user, tenantId } = getVerifiedAuth(c);
      const persistence = c.var.container.persistence;
      if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

      const projectId = c.req.param('id').trim();
      const evaluateeId = c.req.param('evaluateeId').trim();
      if (!projectId || !evaluateeId) {
        throw new ValidationError('Identificador de proyecto o persona evaluada inválido.');
      }

      const parsedQuery = reportQuerySchema.safeParse({
        anonymityThreshold: c.req.query('anonymityThreshold'),
      });
      if (!parsedQuery.success) {
        throw new ValidationError('Parámetro "anonymityThreshold" inválido. Valores permitidos: 1, 2, 3.');
      }

      const report = await persistence.reportService.getIndividualReport(
        tenantId,
        user.id,
        projectId,
        evaluateeId,
        parsedQuery.data.anonymityThreshold,
        c.var.requestId,
      );

      return c.json(successEnvelope(report, c.var.requestId), 200);
    },
  );

  // --- Questionnaire Builder (CFG-01) ---

  router.get('/admin/projects/:id/questionnaire', requireAuth(), requireRole('ADMIN'), async (c) => {
    const { tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const projectId = c.req.param('id').trim();
    if (!projectId) throw new ValidationError('Identificador de proyecto inválido.');

    const questionnaire = await persistence.questionnaireService.getProjectQuestionnaire(tenantId, projectId);
    return c.json(successEnvelope(questionnaire, c.var.requestId), 200);
  });

  router.post('/admin/projects/:id/competencies', requireAuth(), requireRole('ADMIN'), async (c) => {
    const { user, tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const projectId = c.req.param('id').trim();
    if (!projectId) throw new ValidationError('Identificador de proyecto inválido.');

    const body = await parseJsonBody(c, adminCreateCompetencyBodySchema);
    const competency = await persistence.questionnaireService.createCompetency(
      tenantId,
      user.id,
      projectId,
      body,
      c.var.requestId,
    );
    return c.json(successEnvelope({ competency }, c.var.requestId), 201);
  });

  router.patch(
    '/admin/projects/:id/competencies/:competencyId',
    requireAuth(),
    requireRole('ADMIN'),
    async (c) => {
      const { user, tenantId } = getVerifiedAuth(c);
      const persistence = c.var.container.persistence;
      if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

      const projectId = c.req.param('id').trim();
      const competencyId = c.req.param('competencyId').trim();
      if (!projectId || !competencyId) {
        throw new ValidationError('Identificador de proyecto o competencia inválido.');
      }

      const body = await parseJsonBody(c, adminUpdateCompetencyBodySchema);
      const competency = await persistence.questionnaireService.updateCompetency(
        tenantId,
        user.id,
        projectId,
        competencyId,
        body,
        c.var.requestId,
      );
      return c.json(successEnvelope({ competency }, c.var.requestId), 200);
    },
  );

  router.delete(
    '/admin/projects/:id/competencies/:competencyId',
    requireAuth(),
    requireRole('ADMIN'),
    async (c) => {
      const { user, tenantId } = getVerifiedAuth(c);
      const persistence = c.var.container.persistence;
      if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

      const projectId = c.req.param('id').trim();
      const competencyId = c.req.param('competencyId').trim();
      if (!projectId || !competencyId) {
        throw new ValidationError('Identificador de proyecto o competencia inválido.');
      }

      const result = await persistence.questionnaireService.deleteCompetency(
        tenantId,
        user.id,
        projectId,
        competencyId,
        c.var.requestId,
      );
      return c.json(successEnvelope(result, c.var.requestId), 200);
    },
  );

  // --- Level 2: Observable Behaviors CRUD (SCALE-01) ---

  router.post(
    '/admin/projects/:id/competencies/:competencyId/behaviors',
    requireAuth(),
    requireRole('ADMIN'),
    async (c) => {
      const { user, tenantId } = getVerifiedAuth(c);
      const persistence = c.var.container.persistence;
      if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

      const projectId = c.req.param('id').trim();
      const competencyId = c.req.param('competencyId').trim();
      if (!projectId || !competencyId) {
        throw new ValidationError('Identificador de proyecto o competencia inválido.');
      }

      const body = await parseJsonBody(c, adminCreateBehaviorBodySchema);
      const behavior = await persistence.questionnaireService.createBehavior(
        tenantId,
        user.id,
        projectId,
        competencyId,
        body,
        c.var.requestId,
      );
      return c.json(successEnvelope({ behavior }, c.var.requestId), 201);
    },
  );

  router.patch(
    '/admin/projects/:id/behaviors/:behaviorId',
    requireAuth(),
    requireRole('ADMIN'),
    async (c) => {
      const { user, tenantId } = getVerifiedAuth(c);
      const persistence = c.var.container.persistence;
      if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

      const projectId = c.req.param('id').trim();
      const behaviorId = c.req.param('behaviorId').trim();
      if (!projectId || !behaviorId) {
        throw new ValidationError('Identificador de proyecto o comportamiento inválido.');
      }

      const body = await parseJsonBody(c, adminUpdateBehaviorBodySchema);
      const behavior = await persistence.questionnaireService.updateBehavior(
        tenantId,
        user.id,
        projectId,
        behaviorId,
        body,
        c.var.requestId,
      );
      return c.json(successEnvelope({ behavior }, c.var.requestId), 200);
    },
  );

  router.delete(
    '/admin/projects/:id/behaviors/:behaviorId',
    requireAuth(),
    requireRole('ADMIN'),
    async (c) => {
      const { user, tenantId } = getVerifiedAuth(c);
      const persistence = c.var.container.persistence;
      if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

      const projectId = c.req.param('id').trim();
      const behaviorId = c.req.param('behaviorId').trim();
      if (!projectId || !behaviorId) {
        throw new ValidationError('Identificador de proyecto o comportamiento inválido.');
      }

      const result = await persistence.questionnaireService.deleteBehavior(
        tenantId,
        user.id,
        projectId,
        behaviorId,
        c.var.requestId,
      );
      return c.json(successEnvelope(result, c.var.requestId), 200);
    },
  );

  router.post(
    '/admin/projects/:id/competencies/:competencyId/questions',
    requireAuth(),
    requireRole('ADMIN'),
    async (c) => {
      const { user, tenantId } = getVerifiedAuth(c);
      const persistence = c.var.container.persistence;
      if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

      const projectId = c.req.param('id').trim();
      const competencyId = c.req.param('competencyId').trim();
      if (!projectId || !competencyId) {
        throw new ValidationError('Identificador de proyecto o competencia inválido.');
      }

      const body = await parseJsonBody(c, adminCreateQuestionBodySchema);
      const question = await persistence.questionnaireService.createQuestion(
        tenantId,
        user.id,
        projectId,
        competencyId,
        body,
        c.var.requestId,
      );
      return c.json(successEnvelope({ question }, c.var.requestId), 201);
    },
  );

  router.patch(
    '/admin/projects/:id/questions/:questionId',
    requireAuth(),
    requireRole('ADMIN'),
    async (c) => {
      const { user, tenantId } = getVerifiedAuth(c);
      const persistence = c.var.container.persistence;
      if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

      const projectId = c.req.param('id').trim();
      const questionId = c.req.param('questionId').trim();
      if (!projectId || !questionId) {
        throw new ValidationError('Identificador de proyecto o pregunta inválido.');
      }

      const body = await parseJsonBody(c, adminUpdateQuestionBodySchema);
      const question = await persistence.questionnaireService.updateQuestion(
        tenantId,
        user.id,
        projectId,
        questionId,
        body,
        c.var.requestId,
      );
      return c.json(successEnvelope({ question }, c.var.requestId), 200);
    },
  );

  router.delete(
    '/admin/projects/:id/questions/:questionId',
    requireAuth(),
    requireRole('ADMIN'),
    async (c) => {
      const { user, tenantId } = getVerifiedAuth(c);
      const persistence = c.var.container.persistence;
      if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

      const projectId = c.req.param('id').trim();
      const questionId = c.req.param('questionId').trim();
      if (!projectId || !questionId) {
        throw new ValidationError('Identificador de proyecto o pregunta inválido.');
      }

      const result = await persistence.questionnaireService.deleteQuestion(
        tenantId,
        user.id,
        projectId,
        questionId,
        c.var.requestId,
      );
      return c.json(successEnvelope(result, c.var.requestId), 200);
    },
  );

  // --- White-Label Branding (CFG-01) ---

  router.get('/admin/branding', requireAuth(), requireRole('ADMIN'), async (c) => {
    const { tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const branding = await persistence.brandingService.getBranding(tenantId);
    return c.json(successEnvelope({ branding }, c.var.requestId), 200);
  });

  router.patch('/admin/branding', requireAuth(), requireRole('ADMIN'), async (c) => {
    const { user, tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const body = await parseJsonBody(c, updateTenantBrandingBodySchema);
    const branding = await persistence.brandingService.updateBranding(
      tenantId,
      user.id,
      body,
      c.var.requestId,
    );
    return c.json(successEnvelope({ branding }, c.var.requestId), 200);
  });

  return router;
}
