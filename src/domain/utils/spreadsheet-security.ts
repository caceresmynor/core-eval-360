/**
 * OWASP Excel / CSV Formula Injection neutralization (docs/SECURITY.md §6).
 *
 * Prefixes a leading single quote (`'`) whenever a text cell starts with
 * `\t` or `\r`, OR when its first non-whitespace character is `=`, `+`, `-`, or `@`.
 */

const FORMULA_TRIGGER_CHARS = new Set(['=', '+', '-', '@']);

export function sanitizeSpreadsheetCell(value: string): string {
  if (value.length === 0) return value;

  const firstChar = value.charAt(0);
  if (firstChar === '\t' || firstChar === '\r') {
    return `'${value}`;
  }

  const trimmedStart = value.trimStart();
  if (trimmedStart.length > 0 && FORMULA_TRIGGER_CHARS.has(trimmedStart.charAt(0))) {
    return `'${value}`;
  }

  return value;
}

export function sanitizeOptionalSpreadsheetCell(value: string | null | undefined): string {
  if (value === null || value === undefined) return '';
  return sanitizeSpreadsheetCell(value);
}
