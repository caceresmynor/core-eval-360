/**
 * Print helpers: browsers use `document.title` as the default PDF filename
 * when the user chooses "Save as PDF", so we set a descriptive, ASCII-safe title
 * only for the duration of the print dialog.
 */

/** Strips diacritics, collapses non-alphanumerics into `_` and trims leading/trailing `_`. */
export function sanitizeFileNamePart(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function buildPrintTitle(
  prefix: 'Reporte_360' | 'Resumen_360',
  name: string,
  generatedAt: number,
): string {
  const year = new Date(generatedAt).getUTCFullYear();
  return [prefix, sanitizeFileNamePart(name), String(year)].filter((p) => p.length > 0).join('_');
}

const RESTORE_FALLBACK_MS = 60_000;

/** Temporarily swaps `document.title`, prints, and restores it on `afterprint` (with timer fallback). */
export function printWithTitle(title: string): void {
  const previousTitle = document.title;
  let restored = false;
  const restore = (): void => {
    if (restored) return;
    restored = true;
    document.title = previousTitle;
    window.removeEventListener('afterprint', restore);
  };
  document.title = title;
  window.addEventListener('afterprint', restore);
  window.setTimeout(restore, RESTORE_FALLBACK_MS);
  window.print();
}
