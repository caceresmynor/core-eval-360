/**
 * Pure spreadsheet ports (hexagonal architecture).
 * Concrete implementations live in `src/infra/excel/` using safe libraries
 * (`read-excel-file` / `write-excel-file`, never the vulnerable `xlsx` package).
 */

export type SpreadsheetCellValue = string | number | boolean | null;
export type SpreadsheetRow = readonly SpreadsheetCellValue[];

export interface SpreadsheetSheetData {
  readonly name: string;
  readonly rows: readonly SpreadsheetRow[];
  /** Optional column widths (in characters), one per column, in column order. */
  readonly columnWidths?: readonly number[];
}

export interface ISpreadsheetReader {
  /** Reads all rows of the first worksheet from an `.xlsx` binary payload. */
  readFirstSheet(data: Uint8Array): Promise<readonly SpreadsheetRow[]>;
  /** Lists worksheet names in workbook order from an `.xlsx` binary payload. */
  readSheetNames(data: Uint8Array): Promise<readonly string[]>;
  /** Reads all rows of a specific worksheet by name from an `.xlsx` binary payload. */
  readSheetByName(data: Uint8Array, sheetName: string): Promise<readonly SpreadsheetRow[]>;
}

export interface ISpreadsheetWriter {
  /** Generates an `.xlsx` binary payload with a single worksheet. */
  writeSheet(sheetName: string, rows: readonly SpreadsheetRow[]): Promise<Uint8Array>;
  /** Generates an `.xlsx` binary payload with multiple ordered worksheets. */
  writeSheets(sheets: readonly SpreadsheetSheetData[]): Promise<Uint8Array>;
}
