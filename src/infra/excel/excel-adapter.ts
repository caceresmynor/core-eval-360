import { readSheet } from 'read-excel-file/universal-single-thread';
import writeXlsxFile, { type Cell, type Row } from 'write-excel-file/universal-single-thread';

import { ValidationError } from '../../domain/errors';
import type {
  ISpreadsheetReader,
  ISpreadsheetWriter,
  SpreadsheetCellValue,
  SpreadsheetRow,
} from '../../domain/ports/spreadsheet';

function normalizeCell(value: unknown): SpreadsheetCellValue {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return typeof value === 'bigint' ? value.toString() : null;
}

function toWriteCell(value: SpreadsheetCellValue, isHeader: boolean): Cell {
  if (value === null) return null;
  if (typeof value === 'number') {
    return { type: Number, value };
  }
  if (typeof value === 'boolean') {
    return { type: Boolean, value };
  }
  return isHeader ? { type: String, value, fontWeight: 'bold' } : { type: String, value };
}

/**
 * Safe `.xlsx` reader based on `read-excel-file/universal-single-thread`.
 * Compatible with Cloudflare Workers (`workerd`) and Node.js 22.
 */
export class ExcelSpreadsheetReader implements ISpreadsheetReader {
  async readFirstSheet(data: Uint8Array): Promise<readonly SpreadsheetRow[]> {
    if (data.byteLength === 0) {
      throw new ValidationError('El archivo Excel está vacío.');
    }

    try {
      const sheetData = await readSheet(data);
      return sheetData.map((row) => row.map((cell) => normalizeCell(cell)));
    } catch {
      throw new ValidationError('El archivo Excel está corrupto o tiene un formato no válido.');
    }
  }
}

/**
 * Safe `.xlsx` writer based on `write-excel-file/universal-single-thread`.
 * Compatible with Cloudflare Workers (`workerd`) and Node.js 22.
 */
export class ExcelSpreadsheetWriter implements ISpreadsheetWriter {
  async writeSheet(sheetName: string, rows: readonly SpreadsheetRow[]): Promise<Uint8Array> {
    const safeSheetName = sheetName.trim().slice(0, 31) || 'Datos';
    const data: Row[] = rows.map((row, rowIndex) => row.map((cell) => toWriteCell(cell, rowIndex === 0)));

    const output = writeXlsxFile(data, { sheet: safeSheetName });
    const buffer = await output.toArrayBuffer();
    return new Uint8Array(buffer);
  }
}
