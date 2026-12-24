import { Hono } from 'hono';

import { ConflictError, ValidationError } from '../../domain/errors';
import { LIMITS } from '../../shared/constants';
import { importRowsBodySchema } from '../../shared/schemas';
import {
  IMPORT_TEMPLATE_FILENAME,
  IMPORT_TEMPLATE_ROWS,
  IMPORT_TEMPLATE_SHEET_NAME,
} from '../../shared/template';
import { getVerifiedAuth, requireAuth, requireRole } from '../middleware/auth';
import type { AppEnv } from '../types';

const XLSX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const ALLOWED_XLSX_MIME_TYPES = new Set([XLSX_MIME_TYPE, 'application/octet-stream', '']);

/**
 * Bulk Excel import and template download routes (BACK-01 & BACK-02):
 * - POST /api/import          (ADMIN only; supports multipart/form-data and application/json)
 * - GET  /api/import/template (ADMIN only; downloads official White-Label .xlsx template)
 */
export function importRoutes() {
  const router = new Hono<AppEnv>();

  router.get('/import/template', requireAuth(), requireRole('ADMIN'), async (c) => {
    const bytes = await c.var.container.spreadsheetWriter.writeSheet(
      IMPORT_TEMPLATE_SHEET_NAME,
      IMPORT_TEMPLATE_ROWS,
    );

    const body = new Uint8Array(bytes).buffer;
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': XLSX_MIME_TYPE,
        'Content-Disposition': `attachment; filename="${IMPORT_TEMPLATE_FILENAME}"`,
        'Content-Length': String(bytes.byteLength),
      },
    });
  });

  router.post('/import', requireAuth(), requireRole('ADMIN'), async (c) => {
    const { user, tenantId } = getVerifiedAuth(c);
    const persistence = c.var.container.persistence;
    if (!persistence) throw new ConflictError('La base de datos no está enlazada.');

    const contentType = (c.req.header('content-type') ?? '').toLowerCase();

    if (contentType.includes('multipart/form-data')) {
      const formData = await c.req.formData();
      const uploaded = formData.get('file');
      if (!(uploaded instanceof File)) {
        throw new ValidationError('Debes adjuntar un archivo Excel en el campo "file".');
      }

      const lowerName = uploaded.name.trim().toLowerCase();
      if (!lowerName.endsWith('.xlsx')) {
        throw new ValidationError('Solo se permiten archivos con extensión .xlsx.');
      }

      if (!ALLOWED_XLSX_MIME_TYPES.has(uploaded.type.toLowerCase())) {
        throw new ValidationError('Tipo MIME no permitido. Sube un archivo Excel (.xlsx) válido.');
      }

      if (uploaded.size === 0) {
        throw new ValidationError('El archivo Excel enviado está vacío.');
      }

      if (uploaded.size > LIMITS.excelUploadBytes) {
        throw new ValidationError('El archivo excede el tamaño máximo permitido de 10 MB.');
      }

      const bytes = new Uint8Array(await uploaded.arrayBuffer());
      const summary = await persistence.importService.importFromXlsx(tenantId, user.id, bytes, {
        allowCrossTenantCreation: false,
        requestId: c.var.requestId,
      });

      return c.json(summary, summary.errors.length === 0 ? 200 : 207);
    }

    if (contentType.includes('application/json')) {
      const raw: unknown = await c.req.json();
      const parsed = importRowsBodySchema.safeParse(raw);
      if (!parsed.success) {
        throw new ValidationError('El formato del lote JSON de importación no es válido.', {
          issues: parsed.error.issues.map((i) => ({
            path: i.path.join('.') || '(root)',
            message: i.message,
          })),
        });
      }

      const summary = await persistence.importService.importRows(tenantId, user.id, parsed.data.rows, {
        allowCrossTenantCreation: false,
        requestId: c.var.requestId,
      });

      return c.json(summary, summary.errors.length === 0 ? 200 : 207);
    }

    throw new ValidationError(
      'Content-Type no soportado. Usa "multipart/form-data" (archivo .xlsx) o "application/json" ({ rows }).',
    );
  });

  return router;
}
