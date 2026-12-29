import type { ScaleLabels } from './types';

/**
 * Pure TypeScript scale-label helpers (SCALE-01).
 * Safe to import from `src/domain/`, `src/api/`, `src/infra/` and `src/web/`.
 */

export const VALID_SCALE_KEYS = ['1', '2', '3', '4', '5', '6', '7'] as const;
export type ScaleKey = (typeof VALID_SCALE_KEYS)[number];

export const FREQUENCY_SCALE_LABELS_7: ScaleLabels = {
  '1': 'Nunca',
  '2': 'Rara vez',
  '3': 'Ocasionalmente',
  '4': 'A veces',
  '5': 'Frecuentemente',
  '6': 'Casi siempre',
  '7': 'Siempre',
};

export const AGREEMENT_SCALE_LABELS_5: ScaleLabels = {
  '1': 'Totalmente en desacuerdo',
  '2': 'En desacuerdo',
  '3': 'Neutral',
  '4': 'De acuerdo',
  '5': 'Totalmente de acuerdo',
};

export interface ScaleLabelPreset {
  readonly id: 'frequency_1_7' | 'agreement_1_5';
  readonly scaleMax: 5 | 7;
  readonly labels: ScaleLabels;
}

export const SCALE_LABEL_PRESETS: readonly ScaleLabelPreset[] = [
  {
    id: 'frequency_1_7',
    scaleMax: 7,
    labels: FREQUENCY_SCALE_LABELS_7,
  },
  {
    id: 'agreement_1_5',
    scaleMax: 5,
    labels: AGREEMENT_SCALE_LABELS_5,
  },
];

const VALID_KEY_SET: ReadonlySet<string> = new Set<string>(VALID_SCALE_KEYS);

/**
 * Normalizes and validates a scale-labels map.
 * Keeps only integer keys `"1"`..`"7"` with non-empty trimmed values (max 48 chars).
 * Returns `null` when empty or nullish.
 */
export function normalizeScaleLabels(candidate: unknown): ScaleLabels | null {
  if (candidate === null || candidate === undefined) return null;
  if (typeof candidate !== 'object' || Array.isArray(candidate)) return null;

  const entries: [string, string][] = [];
  for (const [rawKey, rawVal] of Object.entries(candidate as Record<string, unknown>)) {
    const key = rawKey.trim();
    if (!VALID_KEY_SET.has(key)) continue;
    if (typeof rawVal !== 'string') continue;
    const label = rawVal.trim();
    if (label.length === 0) continue;
    entries.push([key, label.slice(0, 48)]);
  }

  if (entries.length === 0) return null;
  entries.sort((a, b) => Number(a[0]) - Number(b[0]));
  return Object.fromEntries(entries);
}

/** Parses `projects.scale_labels_json` safely, returning `null` if unset or malformed. */
export function resolveProjectScaleLabels(scaleLabelsJson: string | null | undefined): ScaleLabels | null {
  if (!scaleLabelsJson || scaleLabelsJson.trim().length === 0) return null;
  try {
    const parsed: unknown = JSON.parse(scaleLabelsJson);
    return normalizeScaleLabels(parsed);
  } catch {
    return null;
  }
}

/** Serializes a scale-labels map to canonical JSON text, or `null` when empty. */
export function serializeProjectScaleLabels(labels: ScaleLabels | null | undefined): string | null {
  const normalized = normalizeScaleLabels(labels);
  return normalized ? JSON.stringify(normalized) : null;
}

/** Safe lookup for a numeric scale value without dynamic object indexing. */
export function getScaleLabel(labels: ScaleLabels | null | undefined, value: number): string | undefined {
  if (!labels) return undefined;
  const targetKey = String(value);
  for (const [k, v] of Object.entries(labels)) {
    if (k === targetKey) return v;
  }
  return undefined;
}
