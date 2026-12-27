import { IMPORT_TEMPLATE_HEADERS } from './constants';

export const IMPORT_TEMPLATE_FILENAME = 'core-eval-360-template.xlsx' as const;
export const IMPORT_TEMPLATE_SHEET_NAME = 'Asignaciones360' as const;

/**
 * White-Label template rows:
 * - Row 1: 7 required headers + 3 optional columns (EvaluatorPhone, EvaluateePhone, RelationType).
 * - Rows 2-4: neutral @demo.example samples covering MANAGER, PEER and SELF self-evaluation.
 * Backward compatible: 7-column and 9-column spreadsheets continue to import cleanly.
 */
export const IMPORT_TEMPLATE_ROWS: readonly (readonly string[])[] = [
  [...IMPORT_TEMPLATE_HEADERS],
  [
    'manager@demo.example',
    'Carlos Dirección',
    'employee1@demo.example',
    'Elena Producto',
    'Evaluación Anual 360° 2026',
    'Organización Demo 360',
    'MANAGER',
    '+50255500002',
    '+50255500003',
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
    '+50255500003',
    '',
    'PEER',
  ],
  [
    'employee1@demo.example',
    'Elena Producto',
    'employee1@demo.example',
    'Elena Producto',
    'Evaluación Anual 360° 2026',
    'Organización Demo 360',
    'EMPLOYEE',
    '+50255500003',
    '+50255500003',
    'SELF',
  ],
];
