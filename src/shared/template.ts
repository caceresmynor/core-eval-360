import { IMPORT_EXCEL_HEADERS } from './constants';

export const IMPORT_TEMPLATE_FILENAME = 'core-eval-360-template.xlsx' as const;
export const IMPORT_TEMPLATE_SHEET_NAME = 'Asignaciones360' as const;

/**
 * White-Label template rows (row 1 = exact required headers, rows 2-3 = neutral @demo.example samples).
 * Used both by `scripts/generate-template.ts` (static asset) and `GET /api/import/template`.
 */
export const IMPORT_TEMPLATE_ROWS: readonly (readonly string[])[] = [
  [...IMPORT_EXCEL_HEADERS],
  [
    'manager@demo.example',
    'Carlos Dirección',
    'employee1@demo.example',
    'Elena Producto',
    'Evaluación Anual 360° 2026',
    'Organización Demo 360',
    'MANAGER',
  ],
  [
    'employee1@demo.example',
    'Elena Producto',
    'employee2@demo.example',
    'Diego Ingeniería',
    'Evaluación Anual 360° 2026',
    'Organización Demo 360',
    'EMPLOYEE',
  ],
];
