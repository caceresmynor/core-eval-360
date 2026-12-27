import { Hono } from 'hono';

import { ConflictError, ValidationError } from '../../domain/errors';
import { successEnvelope } from '../../shared/envelope';
import { issueProjectMagicLinksBodySchema, reportQuerySchema } from '../../shared/schemas';
import { getVerifiedAuth, requireAuth, requireRole, resolveBaseUrl } from '../middleware/auth';
import type { AppEnv } from '../types';

/**
 * Admin Panel endpoints (BACK-03 / REP-01), protected by default-deny RBAC:
 * - GET  /api/admin/projects                                  (ADMIN, MANAGER)
 * - GET  /api/admin/projects/:id                              (ADMIN, MANAGER)
 * - POST /api/admin/projects/:id/magic-links                  (ADMIN only)
 * - GET  /api/admin/projects/:id/export                       (ADMIN, MANAGER)
 * - GET  /api/admin/projects/:id/reports                      (ADMIN only)
 * - GET  /api/admin/projects/:id/reports/evaluatees/:evalId   (ADMIN only)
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

  router.get('/admin/projects/:id', requireAuth(), requireRole('ADMIN', 'MANAGER'), async (c) => {
    const { tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const projectId = c.req.param('id').trim();
    if (!projectId) throw new ValidationError('Identificador de proyecto inválido.');

    const project = await persistence.adminProjectService.getProjectDetail(tenantId, projectId);
    return c.json(successEnvelope(project, c.var.requestId), 200);
  });

  router.post('/admin/projects/:id/magic-links', requireAuth(), requireRole('ADMIN'), async (c) => {
    const { user, tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const projectId = c.req.param('id').trim();
    if (!projectId) throw new ValidationError('Identificador de proyecto inválido.');

    let evaluatorId: string | undefined;
    let channel: 'email' | 'whatsapp' | 'both' | undefined;
    let isReminder: boolean | undefined;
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
        channel = parsed.data.channel;
        isReminder = parsed.data.isReminder;
      }
    }

    const result = await persistence.adminProjectService.issueProjectMagicLinks(
      tenantId,
      user.id,
      projectId,
      {
        evaluatorId,
        channel,
        isReminder,
        baseUrl: resolveBaseUrl(c),
        requestId: c.var.requestId,
      },
    );

    return c.json(successEnvelope(result, c.var.requestId), 200);
  });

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

  router.get('/admin/projects/:id/reports', requireAuth(), requireRole('ADMIN'), async (c) => {
    const { user, tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const projectId = c.req.param('id').trim();
    if (!projectId) throw new ValidationError('Identificador de proyecto inválido.');

    const parsedQuery = reportQuerySchema.safeParse({
      anonymityThreshold: c.req.query('anonymityThreshold'),
    });
    if (!parsedQuery.success) {
      throw new ValidationError('Parámetro "anonymityThreshold" inválido. Valores permitidos: 1, 2, 3.');
    }

    const report = await persistence.reportService.getProjectReport(
      tenantId,
      user.id,
      projectId,
      parsedQuery.data.anonymityThreshold,
      c.var.requestId,
    );

    return c.json(successEnvelope(report, c.var.requestId), 200);
  });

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

  return router;
}
