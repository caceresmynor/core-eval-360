import { describe, expect, it } from 'vitest';

import {
  MAX_EXCEL_UPLOAD_BYTES,
  computeGlobalAdminKpis,
  extractFilenameFromContentDisposition,
  extractPendingEvaluators,
  getAdminPermissions,
  interpretImportResponse,
  validateExcelFile,
} from '../src/web/lib/admin-helpers';
import type { AdminAssignmentItemDto, AdminProjectSummaryDto } from '../src/web/lib/api-types';

describe('Admin Panel helpers (FRONT-03)', () => {
  describe('validateExcelFile', () => {
    it('accepts a valid .xlsx file within the 10 MB limit', () => {
      expect(validateExcelFile({ name: 'evaluaciones-2026.xlsx', size: 12_500 })).toEqual({
        valid: true,
      });
      expect(validateExcelFile({ name: 'UPPERCASE.XLSX', size: MAX_EXCEL_UPLOAD_BYTES })).toEqual({
        valid: true,
      });
    });

    it('rejects non-.xlsx extensions', () => {
      const csv = validateExcelFile({ name: 'usuarios.csv', size: 1024 });
      expect(csv.valid).toBe(false);
      if (!csv.valid) {
        expect(csv.code).toBe('INVALID_EXTENSION');
      }

      const legacyXls = validateExcelFile({ name: 'legacy.xls', size: 1024 });
      expect(legacyXls.valid).toBe(false);
      if (!legacyXls.valid) {
        expect(legacyXls.code).toBe('INVALID_EXTENSION');
      }
    });

    it('rejects empty files', () => {
      const result = validateExcelFile({ name: 'vacio.xlsx', size: 0 });
      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.code).toBe('EMPTY_FILE');
      }
    });

    it('rejects files larger than 10 MB', () => {
      const result = validateExcelFile({
        name: 'demasiado-grande.xlsx',
        size: MAX_EXCEL_UPLOAD_BYTES + 1,
      });
      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.code).toBe('FILE_TOO_LARGE');
      }
    });
  });

  describe('interpretImportResponse', () => {
    it('classifies HTTP 200 with zero row errors as full success', () => {
      const payload = {
        success: true,
        totalRowsProcessed: 10,
        assignmentsCreated: 8,
        assignmentsSkipped: 2,
        usersCreated: 4,
        projectsCreated: 1,
        errors: [],
      };

      const result = interpretImportResponse(200, payload);
      expect(result.kind).toBe('success');
      if (result.kind === 'success') {
        expect(result.status).toBe(200);
        expect(result.summary.assignmentsCreated).toBe(8);
        expect(result.summary.assignmentsSkipped).toBe(2);
      }
    });

    it('classifies HTTP 207 Multi-Status with granular row errors as partial', () => {
      const payload = {
        success: false,
        totalRowsProcessed: 3,
        assignmentsCreated: 1,
        assignmentsSkipped: 0,
        usersCreated: 2,
        projectsCreated: 1,
        errors: [
          {
            row: 3,
            field: 'EvaluateeEmail',
            code: 'SELF_ASSIGNMENT_FORBIDDEN',
            message: 'Un usuario no puede evaluarse a sí mismo.',
          },
          {
            row: 4,
            field: 'TenantName',
            code: 'CROSS_TENANT_FORBIDDEN',
            message: 'El TenantName no coincide con tu organización.',
          },
        ],
      };

      const result = interpretImportResponse(207, payload);
      expect(result.kind).toBe('partial');
      if (result.kind === 'partial') {
        expect(result.status).toBe(207);
        expect(result.summary.errors).toHaveLength(2);
        expect(result.summary.errors.at(0)?.code).toBe('SELF_ASSIGNMENT_FORBIDDEN');
      }
    });

    it('classifies HTTP 400 envelope as structural error with backend message', () => {
      const payload = {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Encabezados inválidos en la Fila 1.',
        },
        requestId: 'req-123',
      };

      const result = interpretImportResponse(400, payload);
      expect(result).toEqual({
        kind: 'error',
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Encabezados inválidos en la Fila 1.',
      });
    });

    it('handles HTTP 413 without JSON body gracefully', () => {
      const result = interpretImportResponse(413, null);
      expect(result.kind).toBe('error');
      if (result.kind === 'error') {
        expect(result.status).toBe(413);
        expect(result.code).toBe('PAYLOAD_TOO_LARGE');
      }
    });
  });

  describe('getAdminPermissions (RBAC)', () => {
    it('grants full admin capabilities and all five tabs to ADMIN', () => {
      const perms = getAdminPermissions('ADMIN');
      expect(perms.canAccessAdmin).toBe(true);
      expect(perms.canViewProjects).toBe(true);
      expect(perms.canManageProjects).toBe(true);
      expect(perms.canManageQuestionnaire).toBe(true);
      expect(perms.canManageBranding).toBe(true);
      expect(perms.canExportProjects).toBe(true);
      expect(perms.canViewReports).toBe(true);
      expect(perms.canImportExcel).toBe(true);
      expect(perms.canIssueMagicLinks).toBe(true);
      expect(perms.availableTabs).toEqual(['projects', 'questionnaire', 'reports', 'import', 'branding']);
    });

    it('restricts MANAGER to projects, metrics, and export only', () => {
      const perms = getAdminPermissions('MANAGER');
      expect(perms.canAccessAdmin).toBe(true);
      expect(perms.canViewProjects).toBe(true);
      expect(perms.canManageProjects).toBe(false);
      expect(perms.canManageQuestionnaire).toBe(false);
      expect(perms.canManageBranding).toBe(false);
      expect(perms.canExportProjects).toBe(true);
      expect(perms.canViewReports).toBe(false);
      expect(perms.canImportExcel).toBe(false);
      expect(perms.canIssueMagicLinks).toBe(false);
      expect(perms.availableTabs).toEqual(['projects']);
    });

    it('denies all admin capabilities to EMPLOYEE', () => {
      const perms = getAdminPermissions('EMPLOYEE');
      expect(perms.canAccessAdmin).toBe(false);
      expect(perms.canViewProjects).toBe(false);
      expect(perms.canManageProjects).toBe(false);
      expect(perms.canManageQuestionnaire).toBe(false);
      expect(perms.canManageBranding).toBe(false);
      expect(perms.canExportProjects).toBe(false);
      expect(perms.canViewReports).toBe(false);
      expect(perms.canImportExcel).toBe(false);
      expect(perms.canIssueMagicLinks).toBe(false);
      expect(perms.availableTabs).toEqual([]);
    });
  });

  describe('KPI aggregation, pending evaluators, and download filename', () => {
    it('computes global KPIs across projects', () => {
      const projects: readonly AdminProjectSummaryDto[] = [
        {
          id: 'p1',
          name: 'Evaluación 2026',
          description: null,
          status: 'ACTIVE',
          startsAt: null,
          endsAt: null,
          createdAt: 1000,
          metrics: {
            totalAssignments: 10,
            completedAssignments: 4,
            pendingAssignments: 6,
            completionRate: 40,
          },
        },
        {
          id: 'p2',
          name: 'Evaluación 2025',
          description: null,
          status: 'CLOSED',
          startsAt: null,
          endsAt: null,
          createdAt: 500,
          metrics: {
            totalAssignments: 10,
            completedAssignments: 10,
            pendingAssignments: 0,
            completionRate: 100,
          },
        },
      ];

      expect(computeGlobalAdminKpis(projects)).toEqual({
        totalProjects: 2,
        activeProjects: 1,
        totalAssignments: 20,
        completedAssignments: 14,
        pendingAssignments: 6,
        completionRate: 70,
      });
    });

    it('extracts unique pending evaluators sorted alphabetically', () => {
      const assignments: readonly AdminAssignmentItemDto[] = [
        {
          id: 'a1',
          evaluator: { id: 'u2', name: 'Carlos Ruiz', email: 'carlos@demo.example', role: 'EMPLOYEE' },
          evaluatee: { id: 'u1', name: 'Ana Díaz', email: 'ana@demo.example', role: 'MANAGER' },
          relationship: 'PEER',
          status: 'PENDING',
          completedAt: null,
        },
        {
          id: 'a2',
          evaluator: { id: 'u2', name: 'Carlos Ruiz', email: 'carlos@demo.example', role: 'EMPLOYEE' },
          evaluatee: { id: 'u3', name: 'Luis Pérez', email: 'luis@demo.example', role: 'EMPLOYEE' },
          relationship: 'PEER',
          status: 'PENDING',
          completedAt: null,
        },
        {
          id: 'a3',
          evaluator: { id: 'u1', name: 'Ana Díaz', email: 'ana@demo.example', role: 'MANAGER' },
          evaluatee: { id: 'u2', name: 'Carlos Ruiz', email: 'carlos@demo.example', role: 'EMPLOYEE' },
          relationship: 'MANAGER',
          status: 'COMPLETED',
          completedAt: 123456,
        },
      ];

      expect(extractPendingEvaluators(assignments)).toEqual([
        { id: 'u2', name: 'Carlos Ruiz', email: 'carlos@demo.example', pendingCount: 2 },
      ]);
    });

    it('extracts filename from Content-Disposition or falls back cleanly', () => {
      expect(
        extractFilenameFromContentDisposition(
          'attachment; filename="core-eval-360-template.xlsx"',
          'fallback.xlsx',
        ),
      ).toBe('core-eval-360-template.xlsx');
      expect(extractFilenameFromContentDisposition(null, 'fallback.xlsx')).toBe('fallback.xlsx');
    });
  });
});
