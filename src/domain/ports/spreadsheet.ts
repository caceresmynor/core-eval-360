/**
 * Pure spreadsheet ports (hexagonal architecture).
 * Concrete implementations live in `src/infra/excel/` using safe libraries
 * (`read-excel-file` / `write-excel-file`, never the vulnerable `xlsx` package).
 */

export type SpreadsheetCellValue = string | number | boolean | null;
export type SpreadsheetRow = readonly SpreadsheetCellValue[];

export interface ISpreadsheetReader {
  /** Reads all rows of the first worksheet from an `.xlsx` binary payload. */
  readFirstSheet(data: Uint8Array): Promise<readonly SpreadsheetRow[]>;
}

export interface ISpreadsheetWriter {
  /** Generates an `.xlsx` binary payload with a single worksheet. */
  writeSheet(sheetName: string, rows: readonly SpreadsheetRow[]): Promise<Uint8Array>;
}
