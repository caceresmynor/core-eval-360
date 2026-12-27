import { es } from '../../i18n/es';
import type { DevelopmentInsightDto, JohariInsightDto } from '../../lib/api-types';

/**
 * Formats deterministic PDI insights into Spanish copy.
 * Uses `johariByCompetency` as the single source of truth for Johari Window deltas
 * and (self vs. others) comparisons so PDI recommendations match the Johari card exactly.
 */
export function formatPdiInsight(
  insight: DevelopmentInsightDto,
  johariByCompetency?: ReadonlyMap<string, JohariInsightDto>,
): string {
  const texts = es.admin.reports.pdiInsightText;
  switch (insight.code) {
    case 'PRIORITY_GAP':
      return texts.PRIORITY_GAP(insight.competencyName, insight.metricValue, insight.secondaryValue);
    case 'CONSENSUS_POLARIZED':
      return texts.CONSENSUS_POLARIZED(insight.competencyName, insight.metricValue);
    case 'PERSPECTIVE_UPWARD_BIAS':
      return texts.PERSPECTIVE_UPWARD_BIAS(insight.competencyName, insight.metricValue);
    case 'PERSPECTIVE_HIDDEN_TALENT':
      return texts.PERSPECTIVE_HIDDEN_TALENT(insight.competencyName, insight.metricValue);
    case 'JOHARI_BLIND_SPOT': {
      const johari = johariByCompetency?.get(insight.competencyId);
      const diff = johari ? Math.abs(johari.delta) : Math.abs(insight.metricValue);
      return texts.JOHARI_BLIND_SPOT(insight.competencyName, diff, johari?.selfMean, johari?.othersMean);
    }
    case 'JOHARI_HIDDEN_STRENGTH': {
      const johari = johariByCompetency?.get(insight.competencyId);
      const diff = johari ? Math.abs(johari.delta) : Math.abs(insight.metricValue);
      return texts.JOHARI_HIDDEN_STRENGTH(insight.competencyName, diff, johari?.othersMean, johari?.selfMean);
    }
    case 'CONSOLIDATE_STRENGTH':
      return texts.CONSOLIDATE_STRENGTH(insight.competencyName, insight.metricValue);
  }
}
