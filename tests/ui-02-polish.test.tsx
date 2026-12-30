import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { OrganizationalDashboard } from '../src/web/components/admin/AdminReportsSection';
import { GapBarChart } from '../src/web/components/admin/charts/GapBarChart';
import { OrgCompetencyBarChart } from '../src/web/components/admin/charts/OrgCompetencyBarChart';
import { PerspectiveDotPlot } from '../src/web/components/admin/charts/PerspectiveDotPlot';
import {
  computePolarSectors,
  isEvaluateeReportAvailable,
} from '../src/web/components/admin/charts/polar-geometry';
import { PolarAreaChart } from '../src/web/components/admin/charts/PolarAreaChart';
import { RadarChart } from '../src/web/components/admin/charts/RadarChart';
import { formatPdiInsight } from '../src/web/components/admin/pdi-format';
import adminProjectsSource from '../src/web/components/admin/AdminProjectsSection.tsx?raw';
import { es } from '../src/web/i18n/es';
import type {
  IndividualCompetencyMetricDto,
  JohariInsightDto,
  ProjectAnalyticsReportDto,
} from '../src/web/lib/api-types';

const FIXED_TIMESTAMP = 1_760_000_000_000;

const sampleCompetencies: readonly IndividualCompetencyMetricDto[] = [
  {
    competencyId: 'c1',
    name: 'Liderazgo Colaborativo',
    description: null,
    displayOrder: 1,
    mean: 6.4,
    orgMean: 5.8,
    delta: 0.6,
    stdDev: 0.5,
    consensusLevel: 'HIGH',
    band: 'OUTSTANDING',
    responseCount: 4,
    byRelation: [
      { relation: 'MANAGER', mean: 6.5, count: 2 },
      { relation: 'PEER', mean: 6.3, count: 2 },
    ],
  },
  {
    competencyId: 'c2',
    name: 'Comunicación Efectiva',
    description: null,
    displayOrder: 2,
    mean: 5.1,
    orgMean: 5.3,
    delta: -0.2,
    stdDev: 0.8,
    consensusLevel: 'MODERATE',
    band: 'SOLID',
    responseCount: 4,
    byRelation: [
      { relation: 'MANAGER', mean: 5.0, count: 2 },
      { relation: 'PEER', mean: 5.2, count: 2 },
    ],
  },
  {
    competencyId: 'c3',
    name: 'Orientación a Resultados',
    description: null,
    displayOrder: 3,
    mean: 4.1,
    orgMean: 5.0,
    delta: -0.9,
    stdDev: 1.1,
    consensusLevel: 'MODERATE',
    band: 'DEVELOPING',
    responseCount: 4,
    byRelation: [
      { relation: 'MANAGER', mean: 4.0, count: 2 },
      { relation: 'PEER', mean: 4.2, count: 2 },
    ],
  },
  {
    competencyId: 'c4',
    name: 'Pensamiento Estratégico',
    description: null,
    displayOrder: 4,
    mean: 2.8,
    orgMean: 4.5,
    delta: -1.7,
    stdDev: 1.6,
    consensusLevel: 'POLARIZED',
    band: 'PRIORITY',
    responseCount: 4,
    byRelation: [
      { relation: 'MANAGER', mean: 3.0, count: 2 },
      { relation: 'PEER', mean: 2.6, count: 2 },
    ],
  },
  {
    competencyId: 'c5',
    name: 'Adaptabilidad y Trabajo en Equipo',
    description: null,
    displayOrder: 5,
    mean: 5.9,
    orgMean: 5.5,
    delta: 0.4,
    stdDev: 0.6,
    consensusLevel: 'HIGH',
    band: 'OUTSTANDING',
    responseCount: 4,
    byRelation: [
      { relation: 'MANAGER', mean: 6.0, count: 2 },
      { relation: 'PEER', mean: 5.8, count: 2 },
    ],
  },
];

describe('UI-02: PolarAreaChart, fluid OrgCompetencyBarChart, Heatmap gating & print PDF', () => {
  it('computes equal angular sectors matching competencies.length and proportional radii', () => {
    const sectors = computePolarSectors(sampleCompetencies, 1, 7, 'MANAGER');
    expect(sectors).toHaveLength(sampleCompetencies.length);

    const firstSweep = (sectors[0]?.endAngle ?? 0) - (sectors[0]?.startAngle ?? 0);
    for (const sector of sectors) {
      expect(sector.endAngle - sector.startAngle).toBeCloseTo(firstSweep, 5);
      expect(sector.pathData.startsWith('M ')).toBe(true);
      expect(sector.pathData.endsWith('Z')).toBe(true);
      expect(sector.orgArcData).not.toBeNull();
      expect(sector.overlayArcData).not.toBeNull();
    }

    // Highest score (6.4) must have strictly larger radius than lowest score (2.8)
    const maxRadiusSector = sectors.find((s) => s.competencyId === 'c1');
    const minRadiusSector = sectors.find((s) => s.competencyId === 'c4');
    expect(maxRadiusSector?.radius ?? 0).toBeGreaterThan(minRadiusSector?.radius ?? 0);
  });

  it('renders PolarAreaChart and RadarChart with pure SVG geometry and zero inline styles', () => {
    const polarHtml = renderToStaticMarkup(
      <PolarAreaChart competencies={sampleCompetencies} scaleMin={1} scaleMax={7} overlayRelation={null} />,
    );
    const radarHtml = renderToStaticMarkup(
      <RadarChart competencies={sampleCompetencies} scaleMin={1} scaleMax={7} overlayRelation={null} />,
    );

    expect(polarHtml).toContain('role="img"');
    expect(polarHtml).toContain('Benchmark Org.');
    expect(polarHtml).toContain('Equipo');
    expect(polarHtml).not.toContain('style=');
    for (const comp of sampleCompetencies) {
      expect(polarHtml).toContain(`data-polar-sector="${comp.competencyId}"`);
    }

    expect(radarHtml).toContain('role="img"');
    expect(radarHtml).toContain('Equipo');
    expect(radarHtml).not.toContain('style=');
  });

  it('renders fluid OrgCompetencyBarChart with full competency names and zero inline styles', () => {
    const html = renderToStaticMarkup(
      <OrgCompetencyBarChart
        competencies={sampleCompetencies.map((c) => ({
          competencyId: c.competencyId,
          name: c.name,
          description: c.description,
          displayOrder: c.displayOrder,
          mean: c.mean,
          stdDev: c.stdDev,
          consensusLevel: c.consensusLevel,
          band: c.band,
          responseCount: c.responseCount,
        }))}
        scaleMin={1}
        scaleMax={7}
      />,
    );

    expect(html).toContain('viewBox="0 0 100 10"');
    expect(html).toContain('preserveAspectRatio="none"');
    expect(html).toContain('Adaptabilidad y Trabajo en Equipo');
    expect(html).toContain('Sobresaliente');
    expect(html).not.toContain('style=');
  });

  it('enables report access only when completedCount > 0 and renders PDF print button + sticky Heatmap column', () => {
    expect(isEvaluateeReportAvailable(0)).toBe(false);
    expect(isEvaluateeReportAvailable(1)).toBe(true);
    expect(isEvaluateeReportAvailable(3)).toBe(true);

    const orgReport: ProjectAnalyticsReportDto = {
      projectId: 'p1',
      projectName: 'Evaluación Anual 2026',
      projectStatus: 'ACTIVE',
      tenantName: 'Organización Demo 360',
      generatedAt: FIXED_TIMESTAMP,
      anonymityThreshold: 3,
      participationRate: 60,
      completedAssignments: 6,
      totalAssignments: 10,
      evaluatedCount: 3,
      totalEvaluatees: 4,
      orgOverallMean: 5.4,
      orgStdDev: 0.9,
      orgConsensusLevel: 'MODERATE',
      scaleMin: 1,
      scaleMax: 7,
      competencySummary: sampleCompetencies.map((c) => ({
        competencyId: c.competencyId,
        name: c.name,
        description: c.description,
        displayOrder: c.displayOrder,
        mean: c.orgMean,
        stdDev: c.stdDev,
        consensusLevel: c.consensusLevel,
        band: c.band,
        responseCount: c.responseCount,
      })),
      strongestCompetency: {
        competencyId: 'c1',
        name: 'Liderazgo Colaborativo',
        mean: 5.8,
        band: 'SOLID',
      },
      priorityCompetency: {
        competencyId: 'c4',
        name: 'Pensamiento Estratégico',
        mean: 4.5,
        band: 'DEVELOPING',
      },
      heatmap: [
        {
          evaluateeId: 'u-with-data',
          name: 'Elena Producto',
          email: 'elena@demo.example',
          completedCount: 2,
          pendingCount: 1,
          overallMean: 6.05,
          balancedMean: 6.05,
          orgDelta: 0.65,
          overallBand: 'OUTSTANDING',
          scoresByCompetency: {},
        },
        {
          evaluateeId: 'u-zero-data',
          name: 'Sofía Operaciones',
          email: 'sofia@demo.example',
          completedCount: 0,
          pendingCount: 2,
          overallMean: null,
          balancedMean: null,
          orgDelta: null,
          overallBand: null,
          scoresByCompetency: {},
        },
      ],
    };

    const html = renderToStaticMarkup(
      <OrganizationalDashboard
        report={orgReport}
        onSelectEvaluatee={() => {
          /* no-op for SSR test */
        }}
      />,
    );

    // Print button and sticky column present
    expect(html).toContain('Imprimir / Guardar PDF');
    expect(html).toContain('sticky left-0');
    // Evaluatee with completedCount > 0 gets clickable link hint
    expect(html).toContain('Ver reporte →');
    // Evaluatee with completedCount === 0 has disabled button and "Sin respuestas"
    expect(html).toContain('disabled=""');
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain('Sin respuestas');
    expect(html).not.toContain('style=');
  });

  it('renders fluid GapBarChart without horizontal scroll, clipping, or inline styles', () => {
    const html = renderToStaticMarkup(<GapBarChart competencies={sampleCompetencies} />);
    expect(html).toContain('viewBox="0 0 100 10"');
    expect(html).toContain('preserveAspectRatio="none"');
    expect(html).toContain('Adaptabilidad y Trabajo en Equipo');
    expect(html).toContain('Consenso moderado');
    expect(html).toContain('0.0 (Org)');
    expect(html).not.toContain('min-w-[460px]');
    expect(html).not.toContain('style=');
  });

  it('renders PerspectiveDotPlot and SELF overlay in Radar/Polar with distinct markers and zero inline styles', () => {
    const withSelfAndWeights: readonly IndividualCompetencyMetricDto[] = sampleCompetencies.map((comp) => ({
      ...comp,
      weightedMean: comp.mean,
      selfMean: 6.5,
      byRelation: [
        { relation: 'SELF', mean: 6.5, count: 1 },
        ...comp.byRelation,
        { relation: 'DIRECT_REPORT', mean: 5.5, count: 3 },
      ],
    }));

    const dotPlotHtml = renderToStaticMarkup(
      <PerspectiveDotPlot competencies={withSelfAndWeights} scaleMin={1} scaleMax={7} />,
    );
    expect(dotPlotHtml).toContain('data-dot-relation="SELF"');
    expect(dotPlotHtml).toContain('data-dot-relation="MANAGER"');
    expect(dotPlotHtml).toContain('data-dot-relation="PEER"');
    expect(dotPlotHtml).toContain('data-dot-relation="DIRECT_REPORT"');
    expect(dotPlotHtml).toContain('data-dot-relation="WEIGHTED_360"');
    // WCAG AA high-contrast pills (light + dark + print hooks)
    expect(dotPlotHtml).toContain('data-dotplot-pill="SELF"');
    expect(dotPlotHtml).toContain('border-cyan-300 bg-cyan-50 text-cyan-900');
    expect(dotPlotHtml).toContain('border-indigo-300 bg-indigo-50 text-indigo-900');
    expect(dotPlotHtml).toContain('border-amber-300 bg-amber-50 text-amber-900');
    expect(dotPlotHtml).toContain('border-emerald-300 bg-emerald-50 text-emerald-900');
    expect(dotPlotHtml).toContain('Autoevaluación');
    expect(dotPlotHtml).toContain('Ponderado 360°');
    expect(dotPlotHtml).not.toContain('style=');

    const radarSelfHtml = renderToStaticMarkup(
      <RadarChart competencies={withSelfAndWeights} scaleMin={1} scaleMax={7} overlayRelation="SELF" />,
    );
    expect(radarSelfHtml).toContain('Autoevaluación');
    expect(radarSelfHtml).toContain('stroke-sky-500');
    expect(radarSelfHtml).not.toContain('style=');

    const polarSelfHtml = renderToStaticMarkup(
      <PolarAreaChart competencies={withSelfAndWeights} scaleMin={1} scaleMax={7} overlayRelation="SELF" />,
    );
    expect(polarSelfHtml).toContain('Autoevaluación');
    expect(polarSelfHtml).toContain('stroke-sky-500');
    expect(polarSelfHtml).not.toContain('style=');
  });

  it('formats JOHARI_BLIND_SPOT and JOHARI_HIDDEN_STRENGTH PDI insights with exact delta and means', () => {
    const johariMap = new Map<string, JohariInsightDto>([
      [
        'c-comm',
        {
          competencyId: 'c-comm',
          competencyName: 'Comunicación Efectiva',
          selfMean: 6.5,
          othersMean: 4.33,
          delta: 2.17,
          classification: 'BLIND_SPOT',
        },
      ],
      [
        'c-lead',
        {
          competencyId: 'c-lead',
          competencyName: 'Liderazgo Colaborativo',
          selfMean: 4.5,
          othersMean: 6.36,
          delta: -1.86,
          classification: 'HIDDEN_STRENGTH',
        },
      ],
    ]);

    const blindSpotText = formatPdiInsight(
      {
        code: 'JOHARI_BLIND_SPOT',
        competencyId: 'c-comm',
        competencyName: 'Comunicación Efectiva',
        metricValue: 2.17,
        secondaryValue: 6.5,
      },
      johariMap,
    );
    expect(blindSpotText).toContain('autoevaluación +2.17 puntos por encima de terceros — 6.50 vs. 4.33)');
    expect(blindSpotText).not.toContain('+6.50');
    expect(blindSpotText).not.toContain(')):');

    const hiddenStrengthText = formatPdiInsight(
      {
        code: 'JOHARI_HIDDEN_STRENGTH',
        competencyId: 'c-lead',
        competencyName: 'Liderazgo Colaborativo',
        metricValue: 1.86,
        secondaryValue: 6.36,
      },
      johariMap,
    );
    expect(hiddenStrengthText).not.toContain(')):');
    expect(hiddenStrengthText).toContain(
      'terceros +1.86 puntos por encima de tu autoevaluación — 6.36 vs. 4.50)',
    );
  });
});

describe('HOTFIX-02 print title', () => {
  it('builds sanitized descriptive print titles', async () => {
    const { buildPrintTitle } = await import('../src/web/components/admin/print-title');
    const ts = Date.UTC(2026, 5, 1);
    expect(buildPrintTitle('Reporte_360', 'Carlos Dirección', ts)).toBe('Reporte_360_Carlos_Direccion_2026');
    expect(buildPrintTitle('Resumen_360', 'Evaluación Anual 360', ts)).toBe(
      'Resumen_360_Evaluacion_Anual_360_2026',
    );
  });
});

describe('SCALE-01 PerspectiveDotPlot targetScore reference', () => {
  it('renders vertical targetScore reference marker and legend without inline styles', () => {
    const withTarget: readonly IndividualCompetencyMetricDto[] = sampleCompetencies.map((c, idx) => ({
      ...c,
      targetScore: idx === 0 ? 6 : 5.5,
      deltaVsTarget: c.mean !== null ? Number((c.mean - (idx === 0 ? 6 : 5.5)).toFixed(2)) : null,
    }));
    const html = renderToStaticMarkup(
      <PerspectiveDotPlot competencies={withTarget} scaleMin={1} scaleMax={7} />,
    );
    expect(html).toContain('Perfil esperado');
    expect(html).toContain('Meta: 6');
    expect(html).toContain('Meta: 5.5');
    expect(html).not.toContain('style=');
  });
});

describe('CONSULT-01 PerspectiveDotPlot P25–P75 favorability zone', () => {
  it('renders horizontal P25–P75 shaded band, pill, and legend with zero inline styles', () => {
    const withHistorical: readonly IndividualCompetencyMetricDto[] = sampleCompetencies.map((c) => ({
      ...c,
      historicalBenchmark: {
        historicalMean: 5.4,
        favorabilityMin: 4.8,
        favorabilityMax: 6.1,
        sampleEvaluatees: 8,
        sampleProjects: 2,
        zone: 'IN_ZONE',
      },
    }));
    const html = renderToStaticMarkup(
      <PerspectiveDotPlot competencies={withHistorical} scaleMin={1} scaleMax={7} />,
    );
    expect(html).toContain('data-dot-favorability="true"');
    expect(html).toContain('P25–P75: 4.80–6.10');
    expect(html).toContain('Zona de favorabilidad (P25–P75)');
    expect(html).not.toContain('style=');
  });
});

describe('HOTFIX-03 PDF dynamic badgeText, consultancy copy & Solo WhatsApp contact line', () => {
  it('renders dynamic branding.badgeText (e.g. IP) in OrganizationalDashboard print header instead of hardcoded 360', () => {
    const orgReport: ProjectAnalyticsReportDto = {
      projectId: 'p-pacifico',
      projectName: 'Liderazgo 2025',
      projectStatus: 'CLOSED',
      tenantName: 'Industrias Pacífico S.A.',
      generatedAt: FIXED_TIMESTAMP,
      anonymityThreshold: 3,
      participationRate: 100,
      completedAssignments: 4,
      totalAssignments: 4,
      evaluatedCount: 4,
      totalEvaluatees: 4,
      orgOverallMean: 5.5,
      orgStdDev: 0.4,
      orgConsensusLevel: 'HIGH',
      scaleMin: 1,
      scaleMax: 7,
      competencySummary: sampleCompetencies.map((c) => ({
        competencyId: c.competencyId,
        name: c.name,
        description: c.description,
        displayOrder: c.displayOrder,
        mean: c.orgMean,
        stdDev: c.stdDev,
        consensusLevel: c.consensusLevel,
        band: c.band,
        responseCount: c.responseCount,
      })),
      strongestCompetency: {
        competencyId: 'c1',
        name: 'Liderazgo Colaborativo',
        mean: 5.8,
        band: 'SOLID',
      },
      priorityCompetency: {
        competencyId: 'c4',
        name: 'Pensamiento Estratégico',
        mean: 4.5,
        band: 'DEVELOPING',
      },
      heatmap: [],
    };

    const html = renderToStaticMarkup(
      <OrganizationalDashboard
        report={orgReport}
        brandBadgeText="IP"
        onSelectEvaluatee={() => {
          /* no-op for SSR test */
        }}
      />,
    );

    expect(html).toContain('data-print-brand-badge="org"');
    expect(html).toContain('>IP</div>');
    expect(html).not.toContain('>360</div>');
    expect(html).not.toContain('style=');
  });

  it('pluralizes consultancy tenant summary properly and exposes clear cloning placeholders', () => {
    expect(es.admin.consultancy.statsSummary(1, 1, 1, 1)).toBe('1 proyecto · 1 usuario · 1/1 evaluación');
    expect(es.admin.consultancy.statsSummary(1, 5, 4, 4)).toBe('1 proyecto · 5 usuarios · 4/4 evaluaciones');
    expect(es.admin.consultancy.statsSummary(2, 6, 9, 15)).toBe(
      '2 proyectos · 6 usuarios · 9/15 evaluaciones',
    );
    expect(es.admin.consultancy.cloneCrossProjectPlaceholder).toBe('Selecciona un proyecto origen…');
    expect(es.admin.consultancy.cloneCrossTargetPlaceholder).toBe('Selecciona la empresa destino…');
  });

  it('renders Solo WhatsApp badge only once per pending evaluator card without repeating it in the contact line', () => {
    const src = adminProjectsSource;
    // Contact line renders email only when !evaluator.whatsappOnly, keeping only the Phone line for whatsappOnly
    expect(src).toContain('{!evaluator.whatsappOnly && (');
    expect(src).toContain('<span className="truncate">{evaluator.email}</span>');
    // Only one occurrence of whatsappOnlyBadge inside the pendingEvaluators card block
    const cardStart = src.indexOf('{pendingEvaluators.map((evaluator) => {');
    const cardEnd = src.indexOf('{issueLinksMutation.isError && (', cardStart);
    const cardSnippet = src.slice(cardStart, cardEnd);
    const occurrences = cardSnippet.split('es.admin.magicLinks.whatsappOnlyBadge').length - 1;
    expect(occurrences).toBe(1);
  });
});
