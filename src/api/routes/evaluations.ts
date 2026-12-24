import { Hono } from 'hono';

import { ConflictError, ValidationError } from '../../domain/errors';
import { successEnvelope } from '../../shared/envelope';
import { saveDraftAnswersBodySchema } from '../../shared/schemas';
import { getVerifiedAuth, requireAuth } from '../middleware/auth';
import type { AppEnv } from '../types';

/**
 * Dual-View Evaluator Portal endpoints (BACK-03):
 * - GET  /api/me/evaluations
 * - PUT  /api/assignments/:id/answers
 * - POST /api/assignments/:id/submit
 *
 * Zero-Trust: `tenantId` and `evaluatorId` are ALWAYS derived from the verified session.
 */
export function evaluationRoutes() {
  const router = new Hono<AppEnv>();

  router.get('/me/evaluations', requireAuth(), async (c) => {
    const { user, tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const payload = await persistence.evaluationService.getMyEvaluations(tenantId, user.id);
    return c.json(successEnvelope(payload, c.var.requestId), 200);
  });

  router.put('/assignments/:id/answers', requireAuth(), async (c) => {
    const { user, tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const assignmentId = c.req.param('id').trim();
    if (!assignmentId) throw new ValidationError('Identificador de asignación inválido.');

    const raw: unknown = await c.req.json();
    const parsed = saveDraftAnswersBodySchema.safeParse(raw);
    if (!parsed.success) {
      throw new ValidationError('Las respuestas enviadas no son válidas.', {
        issues: parsed.error.issues.map((i) => ({
          path: i.path.join('.') || '(root)',
          message: i.message,
        })),
      });
    }

    const result = await persistence.evaluationService.saveDraftAnswers(
      tenantId,
      user.id,
      assignmentId,
      parsed.data.answers,
    );
    return c.json(successEnvelope(result, c.var.requestId), 200);
  });

  router.post('/assignments/:id/submit', requireAuth(), async (c) => {
    const { user, tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const assignmentId = c.req.param('id').trim();
    if (!assignmentId) throw new ValidationError('Identificador de asignación inválido.');

    const result = await persistence.evaluationService.submitAssignment(
      tenantId,
      user.id,
      assignmentId,
      c.var.requestId,
    );
    return c.json(successEnvelope(result, c.var.requestId), 200);
  });

  return router;
}
