import { IMPORT_TEMPLATE_HEADERS } from './constants';

export const IMPORT_TEMPLATE_FILENAME = 'core-eval-360-template.xlsx' as const;
export const IMPORT_TEMPLATE_SHEET_NAME = 'Asignaciones360' as const;

/**
 * White-Label template rows:
 * - Row 1: 7 required headers + 8 optional columns (phones, RelationType & demographics).
 * - Rows 2-5: neutral @demo.example samples covering MANAGER, PEER, SELF and WhatsApp-only (empty email + phone).
 * Backward compatible: 7-column, 9-column and 10-column spreadsheets continue to import cleanly.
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
    'Producto',
    'Líder de Producto',
    'EMP-003',
    'F',
    '2022-03-15',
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
    '+50255500004',
    'PEER',
    'Ingeniería',
    'Ingeniero Senior',
    'EMP-004',
    'M',
    '2021-08-01',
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
    'Producto',
    'Líder de Producto',
    'EMP-003',
    'F',
    '2022-03-15',
  ],
  [
    '',
    'Mateo Campo',
    'employee3@demo.example',
    'Sofía Operaciones',
    'Evaluación Anual 360° 2026',
    'Organización Demo 360',
    'EMPLOYEE',
    '+50255500009',
    '',
    'DIRECT_REPORT',
    'Operaciones',
    'Coordinadora Operativa',
    'EMP-005',
    'F',
    '2023-01-10',
  ],
];
