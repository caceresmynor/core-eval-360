/**
 * importRouter.ts
 * Express Router that exposes POST /api/import.
 * Wires together:
 *   - multer  → in-memory file upload (max 10 MB)
 *   - parseExcelBuffer → raw XLSX → typed rows
 *   - processImportRows → upsert logic via Keystone context
 *
 * The Keystone context is read from req.keystoneContext, which is attached
 * by the middleware registered in keystone.ts → extendExpressApp.
 */

import { Router, Request, Response } from 'express';
import multer, { MulterError } from 'multer';
import type { KeystoneContext } from '@keystone-6/core/types';
import { parseExcelBuffer, processImportRows } from './importExcel';

// ---------------------------------------------------------------------------
// Extend Express Request to carry the Keystone context
// ---------------------------------------------------------------------------
declare global {
  namespace Express {
    interface Request {
      keystoneContext?: KeystoneContext;
    }
  }
}

// ---------------------------------------------------------------------------
// Multer configuration – keep files in memory (no temp files on disk)
// ---------------------------------------------------------------------------
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB max
  fileFilter(_req, file, cb) {
    const allowed = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
      'application/vnd.ms-excel', // .xls (legacy)
      'application/octet-stream', // some clients send this for xlsx
    ];
    if (allowed.includes(file.mimetype) || file.originalname.match(/\.(xlsx|xls)$/i)) {
      cb(null, true);
    } else {
      cb(
        new Error(
          `Tipo de archivo no permitido: ${file.mimetype}. Solo se aceptan archivos .xlsx o .xls.`,
        ),
      );
    }
  },
});

// ---------------------------------------------------------------------------
// Router factory
// ---------------------------------------------------------------------------
export function createImportRouter(): Router {
  const router = Router();

  /**
   * POST /api/import
   *
   * Multipart field name: "file"
   * Expects: .xlsx file with columns:
   *   EvaluatorEmail, EvaluatorName, EvaluateeEmail, EvaluateeName,
   *   ProjectName, TenantName, Role (optional – defaults to EMPLOYEE)
   *
   * Returns 200 / 207 (partial errors):
   * {
   *   success: true,
   *   totalRowsProcessed: number,
   *   assignmentsCreated: number,
   *   assignmentsSkipped: number,
   *   usersCreated: number,
   *   projectsCreated: number,
   *   errors: string[]
   * }
   */
  router.post(
    '/import',
    upload.single('file'),
    async (req: Request, res: Response): Promise<void> => {
      try {
        // 1. Validate that the Keystone context was attached by the middleware
        const context = req.keystoneContext;
        if (!context) {
          res.status(500).json({
            success: false,
            message: 'Error interno: el contexto de base de datos no está disponible.',
          });
          return;
        }

        // 2. Validate that a file was actually uploaded
        if (!req.file) {
          res.status(400).json({
            success: false,
            message:
              'No se recibió ningún archivo. Envía el archivo Excel en el campo "file".',
          });
          return;
        }

        // 3. Parse the Excel buffer into typed rows
        const rows = parseExcelBuffer(req.file.buffer);

        // 4. Run the upsert pipeline
        const result = await processImportRows(rows, context);

        // 5. Return a clear summary (207 = partial success when row-level errors exist)
        const hasErrors = result.errors.length > 0;
        res.status(hasErrors ? 207 : 200).json({
          success: true,
          totalRowsProcessed: rows.length,
          assignmentsCreated: result.assignmentsCreated,
          assignmentsSkipped: result.assignmentsSkipped,
          usersCreated: result.usersCreated,
          projectsCreated: result.projectsCreated,
          errors: result.errors,
        });
      } catch (err: unknown) {
        // Handles: missing columns, empty sheet, multer errors, unexpected throws
        if (err instanceof MulterError) {
          res.status(400).json({ success: false, message: `Error de subida: ${err.message}` });
          return;
        }
        const message =
          err instanceof Error ? err.message : 'Error interno del servidor.';
        res.status(500).json({ success: false, message });
      }
    },
  );

  return router;
}

