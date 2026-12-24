import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ExcelSpreadsheetWriter } from '../src/infra/excel/excel-adapter';
import {
  IMPORT_TEMPLATE_FILENAME,
  IMPORT_TEMPLATE_ROWS,
  IMPORT_TEMPLATE_SHEET_NAME,
} from '../src/shared/template';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT_PATH = join(ROOT, 'public', 'templates', IMPORT_TEMPLATE_FILENAME);

async function main(): Promise<void> {
  const writer = new ExcelSpreadsheetWriter();
  const bytes = await writer.writeSheet(IMPORT_TEMPLATE_SHEET_NAME, IMPORT_TEMPLATE_ROWS);
  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
  writeFileSync(OUTPUT_PATH, bytes);
  process.stdout.write(`Generated ${OUTPUT_PATH} (${String(bytes.byteLength)} bytes)\n`);
}

void main();
