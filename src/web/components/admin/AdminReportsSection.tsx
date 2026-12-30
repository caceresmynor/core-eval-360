import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Award,
  BarChart3,
  CheckCircle2,
  Compass,
  Eye,
  Hexagon,
  Lightbulb,
  Loader2,
  MessageSquareQuote,
  PieChart,
  Printer,
  Scale,
  Shield,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';

import type { AssignmentRelationship } from '../../../shared/types';
import { es } from '../../i18n/es';
import {
  ApiClientError,
  apiClient,
  type AnonymityThresholdDto,
  type ConsensusLevelDto,
  type IndividualAnalyticsReportDto,
  type PerformanceBandDto,
  type ProjectAnalyticsReportDto,
} from '../../lib/api-client';
import { GapBarChart } from './charts/GapBarChart';
import { OrgCompetencyBarChart } from './charts/OrgCompetencyBarChart';
import { PerspectiveDotPlot } from './charts/PerspectiveDotPlot';
import { isEvaluateeReportAvailable, type CompetencyProfileMode } from './charts/polar-geometry';
import { PolarAreaChart } from './charts/PolarAreaChart';
import { RadarChart } from './charts/RadarChart';
import { formatPdiInsight } from './pdi-format';
import { buildPrintTitle, printWithTitle } from './print-title';

function bandBadgeClass(band: PerformanceBandDto | null): string {
  switch (band) {
    case 'OUTSTANDING':
      return 'border-brand-success/30 bg-brand-success-bg text-brand-success';
    case 'SOLID':
      return 'border-brand-primary/30 bg-brand-accent-soft text-brand-accent-text';
    case 'DEVELOPING':
      return 'border-brand-warning/30 bg-brand-warning-bg text-brand-warning';
    case 'PRIORITY':
      return 'border-brand-danger/30 bg-brand-danger-bg text-brand-danger';
    case null:
      return 'border-brand-border bg-brand-background text-brand-muted';
  }
}

function bandLabel(band: PerformanceBandDto | null): string {
  if (!band) return es.admin.reports.noDataDash;
  switch (band) {
    case 'OUTSTANDING':
      return es.admin.reports.bandLabels.OUTSTANDING;
    case 'SOLID':
      return es.admin.reports.bandLabels.SOLID;
    case 'DEVELOPING':
      return es.admin.reports.bandLabels.DEVELOPING;
    case 'PRIORITY':
      return es.admin.reports.bandLabels.PRIORITY;
  }
}

function consensusLabel(level: ConsensusLevelDto | null): string {
  if (!level) return es.admin.reports.noDataDash;
  switch (level) {
    case 'HIGH':
      return es.admin.reports.consensusLabels.HIGH;
    case 'MODERATE':
      return es.admin.reports.consensusLabels.MODERATE;
    case 'POLARIZED':
      return es.admin.reports.consensusLabels.POLARIZED;
  }
}

function consensusBadgeClass(level: ConsensusLevelDto | null): string {
  switch (level) {
    case 'HIGH':
      return 'text-brand-success';
    case 'MODERATE':
      return 'text-brand-warning';
    case 'POLARIZED':
      return 'text-brand-danger';
    case null:
      return 'text-brand-muted';
  }
}

function relationLabel(relation: AssignmentRelationship): string {
  switch (relation) {
    case 'SELF':
      return es.relationships.SELF;
    case 'MANAGER':
      return es.relationships.MANAGER;
    case 'PEER':
      return es.relationships.PEER;
    case 'DIRECT_REPORT':
      return es.relationships.DIRECT_REPORT;
    case 'OTHER':
      return es.relationships.OTHER;
  }
}

function formatDelta(delta: number | null): string {
  if (delta === null) return es.admin.reports.noDataDash;
  return `${delta >= 0 ? '+' : ''}${delta.toFixed(2)}`;
}

function formatDateEs(timestampMs: number): string {
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(timestampMs));
}

function favorabilityZoneBadgeClass(zone: 'ABOVE_ZONE' | 'IN_ZONE' | 'BELOW_ZONE' | null): string {
  switch (zone) {
    case 'ABOVE_ZONE':
      return 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-100';
    case 'IN_ZONE':
      return 'border-violet-300 bg-violet-50 text-violet-900 dark:border-violet-700 dark:bg-violet-950/60 dark:text-violet-100';
    case 'BELOW_ZONE':
      return 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100';
    case null:
      return 'border-brand-border bg-brand-background text-brand-muted';
  }
}

interface OrganizationalDashboardProps {
  readonly report: ProjectAnalyticsReportDto;
  readonly brandBadgeText?: string | undefined;
  readonly onSelectEvaluatee: (evaluateeId: string) => void;
}

export function OrganizationalDashboard({
  report,
  brandBadgeText = '360',
  onSelectEvaluatee,
}: OrganizationalDashboardProps) {
  const r = es.admin.reports;

  if (report.completedAssignments === 0) {
    return (
      <section className="border-brand-border bg-brand-surface rounded-2xl border p-8 text-center shadow-xs">
        <BarChart3 className="text-brand-muted mx-auto size-10" />
        <h2 className="text-brand-ink mt-3 text-base font-semibold">{r.noCompletedTitle}</h2>
        <p className="text-brand-muted mx-auto mt-1 max-w-lg text-sm">{r.noCompletedDescription}</p>
      </section>
    );
  }

  return (
    <div className="print-report-stack space-y-6">
      {/* Top Action Bar for Organizational PDF Export + Active Context Badges */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {report.activeDepartment && (
            <span className="border-brand-primary/30 bg-brand-accent-soft text-brand-accent-text inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold">
              {r.departmentActiveBadge(report.activeDepartment)}
            </span>
          )}
          {report.benchmarkGroup && (
            <span className="inline-flex items-center rounded-full border border-violet-300 bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-900 dark:border-violet-700 dark:bg-violet-950/60 dark:text-violet-100">
              {es.admin.projects.benchmarkGroup.activeBadge(report.benchmarkGroup)}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            printWithTitle(buildPrintTitle('Resumen_360', report.projectName, report.generatedAt));
          }}
          className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold shadow-xs transition-colors"
        >
          <Printer className="size-4" />
          {r.printPdfButton}
        </button>
      </div>

      {/* Print-only White-Label Executive Summary Header */}
      <section className="print-avoid-break print-card-compact border-brand-border bg-brand-surface hidden rounded-2xl border p-5 print:block">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              aria-hidden="true"
              data-print-brand-badge="org"
              className="bg-brand-primary text-brand-primary-contrast rounded-brand grid size-11 shrink-0 place-items-center text-sm font-bold"
            >
              {brandBadgeText}
            </div>
            <div>
              <p className="text-brand-primary text-xs font-semibold tracking-wide uppercase">
                {`${report.tenantName} · ${r.orgHeaderBadge}`}
              </p>
              <h2 className="text-brand-ink mt-0.5 text-xl font-bold">{report.projectName}</h2>
              {report.activeDepartment && (
                <p className="text-brand-muted text-xs font-medium">
                  {r.departmentActiveBadge(report.activeDepartment)}
                </p>
              )}
            </div>
          </div>
          <div className="text-brand-muted space-y-0.5 text-right text-xs">
            <p>{`${r.generatedAtLabel}: ${formatDateEs(report.generatedAt)}`}</p>
            <p>{r.kpiParticipationSub(report.completedAssignments, report.totalAssignments)}</p>
          </div>
        </div>
      </section>

      {/* Executive KPI Cards: Row 1 (numeric summary), Row 2 (paired Strongest & Priority) */}
      <section className="print-avoid-break space-y-3 print:space-y-2">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 print:grid-cols-3 print:gap-2">
          <div className="border-brand-border bg-brand-surface rounded-2xl border p-4 shadow-xs print:rounded-xl print:p-2.5 print:shadow-none">
            <p className="text-brand-muted text-xs font-medium">{r.kpiParticipation}</p>
            <p className="text-brand-ink mt-1 text-2xl font-bold print:text-xl">{`${report.participationRate.toFixed(0)}%`}</p>
            <p className="text-brand-muted mt-0.5 text-xs">
              {r.kpiParticipationSub(report.completedAssignments, report.totalAssignments)}
            </p>
          </div>

          <div className="border-brand-border bg-brand-surface rounded-2xl border p-4 shadow-xs print:rounded-xl print:p-2.5 print:shadow-none">
            <p className="text-brand-muted text-xs font-medium">{r.kpiOrgMean}</p>
            <p className="text-brand-primary mt-1 text-2xl font-bold print:text-xl">
              {report.orgOverallMean !== null ? report.orgOverallMean.toFixed(2) : r.noDataDash}
            </p>
            <p className="text-brand-muted mt-0.5 text-xs">
              {r.kpiOrgScale(report.scaleMin, report.scaleMax)}
            </p>
          </div>

          <div className="border-brand-border bg-brand-surface col-span-2 rounded-2xl border p-4 shadow-xs sm:col-span-1 print:col-span-1 print:rounded-xl print:p-2.5 print:shadow-none">
            <p className="text-brand-muted text-xs font-medium">{r.kpiConsensus}</p>
            <p className={`mt-1 text-lg font-bold ${consensusBadgeClass(report.orgConsensusLevel)}`}>
              {consensusLabel(report.orgConsensusLevel)}
            </p>
            <p className="text-brand-muted mt-0.5 text-xs">
              {report.orgStdDev !== null ? `σ = ${report.orgStdDev.toFixed(2)}` : r.noDataDash}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 print:gap-2">
          <div className="border-brand-border bg-brand-surface rounded-2xl border p-4 shadow-xs print:rounded-xl print:p-2.5 print:shadow-none">
            <p className="text-brand-muted flex items-center gap-1 text-xs font-medium">
              <Award className="text-brand-success size-3.5 shrink-0" />
              <span>{r.kpiStrongest}</span>
            </p>
            <p className="text-brand-ink mt-1.5 line-clamp-2 text-sm leading-snug font-semibold">
              {report.strongestCompetency?.name ?? r.noDataDash}
            </p>
            <p className="text-brand-success mt-1 text-sm font-bold tabular-nums">
              {report.strongestCompetency ? report.strongestCompetency.mean.toFixed(2) : r.noDataDash}
            </p>
          </div>

          <div className="border-brand-border bg-brand-surface rounded-2xl border p-4 shadow-xs print:rounded-xl print:p-2.5 print:shadow-none">
            <p className="text-brand-muted flex items-center gap-1 text-xs font-medium">
              <Target className="text-brand-warning size-3.5 shrink-0" />
              <span>{r.kpiPriority}</span>
            </p>
            <p className="text-brand-ink mt-1.5 line-clamp-2 text-sm leading-snug font-semibold">
              {report.priorityCompetency?.name ?? r.noDataDash}
            </p>
            <p className="text-brand-warning mt-1 text-sm font-bold tabular-nums">
              {report.priorityCompetency ? report.priorityCompetency.mean.toFixed(2) : r.noDataDash}
            </p>
          </div>
        </div>
      </section>

      {/* Organizational Competency Bar Chart (100% fluid SVG rows) */}
      <section className="print-avoid-break print-card-compact border-brand-border bg-brand-surface rounded-2xl border p-4 shadow-xs sm:p-5">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between print:mb-2">
          <div>
            <h2 className="text-brand-ink text-base font-semibold">{r.orgChartTitle}</h2>
            <p className="text-brand-muted text-xs">{r.orgChartSubtitle}</p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {(['OUTSTANDING', 'SOLID', 'DEVELOPING', 'PRIORITY'] as const).map((band) => (
              <span
                key={band}
                className={`rounded-full border px-2 py-0.5 font-medium whitespace-nowrap ${bandBadgeClass(band)}`}
              >
                {bandLabel(band)}
              </span>
            ))}
          </div>
        </div>
        <OrgCompetencyBarChart
          competencies={report.competencySummary}
          scaleMin={report.scaleMin}
          scaleMax={report.scaleMax}
        />
      </section>

      {/* Organizational Heatmap Table */}
      <section className="print-avoid-break border-brand-border bg-brand-surface overflow-hidden rounded-2xl border shadow-xs print:overflow-visible">
        <div className="border-brand-border border-b px-4 py-4 sm:px-5">
          <h2 className="text-brand-ink text-base font-semibold">{r.heatmapTitle}</h2>
          <p className="text-brand-muted text-xs">{r.heatmapSubtitle}</p>
        </div>

        <div className="print-overflow-visible overflow-x-auto">
          <table className="print-table-fit w-full min-w-[700px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-brand-border bg-brand-background text-brand-muted border-b text-[11px]">
                <th className="bg-brand-background border-brand-border print-unsticky sticky left-0 z-10 min-w-40 border-r px-3 py-2.5 font-semibold shadow-[2px_0_6px_-2px_rgba(15,23,42,0.08)] print:min-w-0 print:border-r-0">
                  {r.heatmapColEvaluatee}
                </th>
                <th className="px-2 py-2.5 text-center font-semibold whitespace-nowrap">
                  {r.heatmapColCompleted}
                </th>
                {report.competencySummary.map((comp) => (
                  <th
                    key={comp.competencyId}
                    className="max-w-28 px-1.5 py-2.5 text-center leading-tight font-semibold"
                  >
                    <span>{comp.name}</span>
                  </th>
                ))}
                <th className="px-2 py-2.5 text-center font-semibold whitespace-nowrap">
                  {r.heatmapColOverall}
                </th>
                <th className="px-2 py-2.5 text-center font-semibold whitespace-nowrap">
                  {r.heatmapColDelta}
                </th>
                <th className="no-print px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                  {r.heatmapColAction}
                </th>
              </tr>
            </thead>
            <tbody className="divide-brand-border divide-y">
              {report.heatmap.map((row) => {
                const compScoreMap = new Map(Object.entries(row.scoresByCompetency));
                const canOpenReport = isEvaluateeReportAvailable(row.completedCount);

                return (
                  <tr key={row.evaluateeId} className="group hover:bg-brand-background/40 transition-colors">
                    <td className="bg-brand-surface border-brand-border print-unsticky sticky left-0 z-10 border-r px-3 py-2.5 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.08)] print:border-r-0">
                      {canOpenReport ? (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectEvaluatee(row.evaluateeId);
                          }}
                          className="group/link block w-full text-left focus:outline-none"
                        >
                          <p className="text-brand-ink group-hover/link:text-brand-primary text-xs font-semibold transition-colors sm:text-sm">
                            {row.name}
                          </p>
                          {(row.department ?? row.position) && (
                            <p className="text-brand-muted truncate text-[11px] font-medium">
                              {[row.department, row.position].filter(Boolean).join(' · ')}
                            </p>
                          )}
                          <p className="text-brand-muted truncate text-[11px]">
                            {row.email.endsWith('@whatsapp.local')
                              ? es.admin.magicLinks.whatsappOnlyBadge
                              : row.email}
                          </p>
                          <p className="no-print text-brand-primary mt-0.5 text-[11px] font-medium">
                            {r.viewReportLink}
                          </p>
                        </button>
                      ) : (
                        <div aria-disabled="true" className="opacity-70">
                          <p className="text-brand-ink text-xs font-semibold sm:text-sm">{row.name}</p>
                          {(row.department ?? row.position) && (
                            <p className="text-brand-muted truncate text-[11px] font-medium">
                              {[row.department, row.position].filter(Boolean).join(' · ')}
                            </p>
                          )}
                          <p className="text-brand-muted truncate text-[11px]">
                            {row.email.endsWith('@whatsapp.local')
                              ? es.admin.magicLinks.whatsappOnlyBadge
                              : row.email}
                          </p>
                          <p className="text-brand-muted mt-0.5 text-[11px]">{r.pendingEvaluationsOnly}</p>
                        </div>
                      )}
                    </td>
                    <td className="text-brand-muted px-2 py-2.5 text-center text-xs font-medium tabular-nums whitespace-nowrap">
                      {`${String(row.completedCount)} / ${String(row.completedCount + row.pendingCount)}`}
                    </td>
                    {report.competencySummary.map((comp) => {
                      const cell = compScoreMap.get(comp.competencyId);
                      return (
                        <td key={comp.competencyId} className="px-1.5 py-2.5 text-center">
                          {cell && cell.mean !== null ? (
                            <span
                              className={`inline-flex min-w-11 items-center justify-center rounded-lg border px-1.5 py-1 text-xs font-semibold tabular-nums ${bandBadgeClass(cell.band)}`}
                            >
                              {cell.mean.toFixed(2)}
                            </span>
                          ) : (
                            <span className="text-brand-muted text-xs">{r.noDataDash}</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-2 py-2.5 text-center">
                      {row.overallMean !== null ? (
                        <span
                          className={`inline-flex items-center rounded-lg border px-2 py-1 text-xs font-bold tabular-nums ${bandBadgeClass(row.overallBand)}`}
                        >
                          {row.overallMean.toFixed(2)}
                        </span>
                      ) : (
                        <span className="text-brand-muted text-[11px]">{r.pendingEvaluationsOnly}</span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-center text-xs font-semibold tabular-nums whitespace-nowrap">
                      <span
                        className={
                          row.orgDelta === null
                            ? 'text-brand-muted'
                            : row.orgDelta >= 0
                              ? 'text-brand-success'
                              : 'text-brand-danger'
                        }
                      >
                        {formatDelta(row.orgDelta)}
                      </span>
                    </td>
                    <td className="no-print px-3 py-2.5 text-right">
                      <button
                        type="button"
                        disabled={!canOpenReport}
                        aria-disabled={!canOpenReport}
                        onClick={() => {
                          if (!canOpenReport) return;
                          onSelectEvaluatee(row.evaluateeId);
                        }}
                        className={
                          canOpenReport
                            ? 'border-brand-border bg-brand-surface text-brand-ink hover:border-brand-primary hover:text-brand-primary inline-flex min-h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-medium whitespace-nowrap transition-colors'
                            : 'border-brand-border bg-brand-background text-brand-muted inline-flex min-h-9 cursor-not-allowed items-center gap-1 rounded-xl border px-2.5 text-[11px] font-medium whitespace-nowrap opacity-60'
                        }
                      >
                        <Eye className="size-3.5 shrink-0" />
                        {canOpenReport ? r.viewReportButton : r.pendingEvaluationsOnly}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

interface IndividualReportViewProps {
  readonly report: IndividualAnalyticsReportDto;
  readonly brandBadgeText?: string | undefined;
  readonly onBack: () => void;
}

function IndividualReportView({ report, brandBadgeText = '360', onBack }: IndividualReportViewProps) {
  const r = es.admin.reports;
  const [overlayRelation, setOverlayRelation] = useState<AssignmentRelationship | null>(null);
  const [chartMode, setChartMode] = useState<CompetencyProfileMode>('radar');

  const effectiveOverlayRelation =
    overlayRelation !== null && report.relationGroups.some((g) => g.relation === overlayRelation)
      ? overlayRelation
      : null;

  const overallMean = report.completedAssignments > 0 ? report.overallMean : null;
  const primaryScore = report.weightedMean ?? overallMean;
  const supportsPolarToggle = report.competencies.length >= 3;
  const activeChartMode: CompetencyProfileMode = supportsPolarToggle ? chartMode : 'radar';

  const effectiveWeightBreakdown = (() => {
    const ew = report.effectiveWeights;
    if (!ew) return null;
    const parts: string[] = [];
    if (ew.MANAGER > 0) parts.push(`${es.relationships.MANAGER} ${ew.MANAGER.toFixed(1)}%`);
    if (ew.DIRECT_REPORT > 0) parts.push(`${es.relationships.DIRECT_REPORT} ${ew.DIRECT_REPORT.toFixed(1)}%`);
    if (ew.PEER > 0) parts.push(`${es.relationships.PEER} ${ew.PEER.toFixed(1)}%`);
    return parts.length > 0 ? parts.join(' · ') : null;
  })();

  const scopeBadgeText =
    report.evaluationScope === '360'
      ? r.scope360Badge
      : report.evaluationScope === '270'
        ? r.scope270Badge
        : report.evaluationScope === 'PARTIAL'
          ? r.scopePartialBadge
          : null;

  const johariByCompetency = useMemo(
    () => new Map((report.johariInsights ?? []).map((item) => [item.competencyId, item])),
    [report.johariInsights],
  );

  return (
    <div className="print-report-stack space-y-6">
      {/* Top Action Bar (hidden on print) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="border-brand-border bg-brand-surface text-brand-ink hover:border-brand-primary hover:text-brand-primary inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors"
        >
          <ArrowLeft className="size-4" />
          {r.backToSummary}
        </button>

        <button
          type="button"
          onClick={() => {
            printWithTitle(buildPrintTitle('Reporte_360', report.evaluatee.name, report.generatedAt));
          }}
          className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold shadow-xs transition-colors"
        >
          <Printer className="size-4" />
          {r.printPdfButton}
        </button>
      </div>

      {/* White-Label Executive Report Header */}
      <section className="print-avoid-break print-card-compact border-brand-border bg-brand-surface rounded-2xl border p-6 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between print:flex-row print:gap-2">
          <div className="flex items-start gap-3.5 print:gap-2.5">
            <div
              aria-hidden="true"
              data-print-brand-badge="individual"
              className="bg-brand-primary text-brand-primary-contrast rounded-brand grid size-12 shrink-0 place-items-center text-base font-bold print:size-9 print:text-xs"
            >
              {brandBadgeText}
            </div>
            <div>
              <p className="text-brand-primary text-xs font-semibold tracking-wide uppercase print:text-[10px]">
                {`${report.tenantName} · ${r.individualHeaderBadge}`}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                <h2 className="text-brand-ink text-xl font-bold sm:text-2xl print:text-lg">
                  {report.evaluatee.name}
                </h2>
                {scopeBadgeText && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold print:px-2 print:text-[10px] ${
                      report.evaluationScope === '360'
                        ? 'border-brand-success/30 bg-brand-success-bg text-brand-success'
                        : 'border-brand-primary/30 bg-brand-accent-soft text-brand-accent-text'
                    }`}
                  >
                    <Scale className="size-3" />
                    {scopeBadgeText}
                  </span>
                )}
              </div>
              <p className="text-brand-muted text-sm print:text-xs">
                {report.evaluatee.email.endsWith('@whatsapp.local')
                  ? es.admin.magicLinks.whatsappOnlyBadge
                  : report.evaluatee.email}
              </p>
              {(report.evaluatee.department ?? report.evaluatee.position) && (
                <p className="text-brand-muted text-xs font-medium print:text-[10px]">
                  {[report.evaluatee.department, report.evaluatee.position].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
          </div>

          <div className="text-brand-muted space-y-1 text-xs sm:text-right print:space-y-0.5 print:text-right print:text-[10px]">
            <p className="text-brand-ink text-sm font-semibold print:text-xs">{report.projectName}</p>
            <p>{`${r.generatedAtLabel}: ${formatDateEs(report.generatedAt)}`}</p>
            <p>{r.completedEvaluationsLabel(report.completedAssignments, report.totalAssignments)}</p>
          </div>
        </div>

        {effectiveWeightBreakdown && (
          <div className="border-brand-border bg-brand-background/60 text-brand-muted mt-4 flex flex-wrap items-center gap-2 rounded-xl border px-3.5 py-2 text-xs print:mt-2 print:px-2.5 print:py-1 print:text-[10px]">
            <Scale className="text-brand-primary size-3.5 shrink-0" />
            <span>{r.effectiveWeightsNotice(effectiveWeightBreakdown)}</span>
          </div>
        )}

        {report.historicalBenchmark && (
          <div
            data-historical-benchmark-banner="true"
            className="mt-3 flex flex-col gap-2 rounded-xl border border-violet-300 bg-violet-50/70 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between dark:border-violet-700 dark:bg-violet-950/40 print:mt-2 print:px-2.5 print:py-1.5 print:text-[10px]"
          >
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-violet-950 dark:text-violet-100">
                  {r.historicalBenchmarkTitle}
                </span>
                {report.historicalBenchmark.zone && (
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold print:text-[9px] ${favorabilityZoneBadgeClass(report.historicalBenchmark.zone)}`}
                  >
                    {r.historicalBenchmarkZones[report.historicalBenchmark.zone]}
                  </span>
                )}
              </div>
              <p className="text-violet-900/90 tabular-nums dark:text-violet-200">
                {r.historicalBenchmarkRange(
                  report.historicalBenchmark.favorabilityMin,
                  report.historicalBenchmark.favorabilityMax,
                  report.historicalBenchmark.historicalMean,
                )}
              </p>
            </div>
            <p className="font-medium text-violet-900/80 sm:text-right dark:text-violet-200/90">
              {r.historicalBenchmarkSample(
                report.historicalBenchmark.sampleEvaluatees,
                report.historicalBenchmark.sampleProjects,
              )}
            </p>
          </div>
        )}

        {report.anonymityApplied && (
          <div className="border-brand-primary/25 bg-brand-accent-soft text-brand-accent-text mt-3 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs print:mt-2 print:px-2.5 print:py-1.5 print:text-[10px]">
            <Shield className="mt-0.5 size-4 shrink-0 print:size-3.5" />
            <span>{r.anonymityAppliedBanner(report.anonymityThreshold)}</span>
          </div>
        )}
      </section>

      {primaryScore === null ? (
        <section className="border-brand-border bg-brand-surface rounded-2xl border p-8 text-center shadow-xs">
          <Users className="text-brand-muted mx-auto size-10" />
          <h3 className="text-brand-ink mt-3 text-base font-semibold">{r.noIndividualResponsesTitle}</h3>
          <p className="text-brand-muted mx-auto mt-1 max-w-lg text-sm">{r.noIndividualResponsesBody}</p>
        </section>
      ) : (
        <>
          {/* Individual KPI Strip */}
          <section className="print-avoid-break grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 print:grid-cols-5 print:gap-2">
            <div className="border-brand-border bg-brand-surface rounded-2xl border p-4 shadow-xs print:rounded-xl print:p-2.5 print:shadow-none">
              <p className="text-brand-muted text-xs font-medium print:text-[10px]">
                {r.kpiIndividualWeighted}
              </p>
              <p className="text-brand-primary mt-1 text-2xl font-bold tabular-nums print:mt-0.5 print:text-lg">
                {primaryScore.toFixed(2)}
              </p>
              <span
                className={`mt-1.5 inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold print:mt-1 print:px-1.5 print:text-[9px] ${bandBadgeClass(report.overallBand)}`}
              >
                {bandLabel(report.overallBand)}
              </span>
            </div>

            <div className="border-brand-border bg-brand-surface rounded-2xl border p-4 shadow-xs print:rounded-xl print:p-2.5 print:shadow-none">
              <p className="text-brand-muted text-xs font-medium print:text-[10px]">{r.kpiIndividualSelf}</p>
              <p className="mt-1 text-2xl font-bold text-sky-600 tabular-nums dark:text-sky-400 print:mt-0.5 print:text-lg">
                {report.selfMean !== null && report.selfMean !== undefined
                  ? report.selfMean.toFixed(2)
                  : r.noDataDash}
              </p>
              <p className="text-brand-muted mt-1 text-xs print:mt-0.5 print:text-[10px]">
                {report.selfVsOthersDelta !== null && report.selfVsOthersDelta !== undefined
                  ? r.kpiIndividualSelfDelta(report.selfVsOthersDelta)
                  : r.kpiIndividualSelfNA}
              </p>
            </div>

            <div className="border-brand-border bg-brand-surface rounded-2xl border p-4 shadow-xs print:rounded-xl print:p-2.5 print:shadow-none">
              <p className="text-brand-muted text-xs font-medium print:text-[10px]">
                {r.kpiIndividualOrgDelta}
              </p>
              <p
                className={`mt-1 text-2xl font-bold tabular-nums print:mt-0.5 print:text-lg ${
                  report.orgDelta === null
                    ? 'text-brand-muted'
                    : report.orgDelta >= 0
                      ? 'text-brand-success'
                      : 'text-brand-danger'
                }`}
              >
                {formatDelta(report.orgDelta)}
              </p>
              <p className="text-brand-muted mt-1 text-xs print:mt-0.5 print:text-[10px]">
                {report.orgMean !== null ? `Org: ${report.orgMean.toFixed(2)}` : r.noDataDash}
              </p>
            </div>

            <div className="border-brand-border bg-brand-surface rounded-2xl border p-4 shadow-xs print:rounded-xl print:p-2.5 print:shadow-none">
              <p className="text-brand-muted text-xs font-medium print:text-[10px]">
                {r.kpiIndividualPercentile}
              </p>
              <p className="text-brand-ink mt-1 text-2xl font-bold tabular-nums print:mt-0.5 print:text-lg">
                {report.percentile !== null ? `P${String(Math.round(report.percentile))}` : r.noDataDash}
              </p>
              <p className="text-brand-muted mt-1 text-xs print:mt-0.5 print:text-[10px]">
                {report.percentile !== null
                  ? `${report.percentile.toFixed(1)}%`
                  : r.kpiIndividualPercentileNA}
              </p>
            </div>

            <div className="border-brand-border bg-brand-surface col-span-2 rounded-2xl border p-4 shadow-xs sm:col-span-1 print:col-span-1 print:rounded-xl print:p-2.5 print:shadow-none">
              <p className="text-brand-muted text-xs font-medium print:text-[10px]">
                {r.kpiIndividualConsensus}
              </p>
              <p
                className={`mt-1 text-lg font-bold print:mt-0.5 print:text-sm ${consensusBadgeClass(report.consensusLevel)}`}
              >
                {consensusLabel(report.consensusLevel)}
              </p>
              <p className="text-brand-muted mt-1 text-xs print:mt-0.5 print:text-[10px]">
                {report.overallStdDev !== null ? `σ = ${report.overallStdDev.toFixed(2)}` : r.noDataDash}
              </p>
            </div>
          </section>

          {/* Visible Perspectives Breakdown */}
          {report.relationGroups.length > 0 && (
            <section className="print-avoid-break print-card-compact border-brand-border bg-brand-surface rounded-2xl border p-5 shadow-xs">
              <h3 className="text-brand-ink text-sm font-semibold print:text-xs">{r.perspectivesTitle}</h3>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 print:mt-2 print:grid-cols-5 print:gap-2">
                {report.relationGroups.map((group) => (
                  <div
                    key={group.relation}
                    className={`flex items-center justify-between rounded-xl border px-4 py-3 print:px-2.5 print:py-1.5 ${
                      group.relation === 'SELF'
                        ? 'border-sky-500/30 bg-sky-500/5'
                        : 'border-brand-border bg-brand-background/50'
                    }`}
                  >
                    <div>
                      <p className="text-brand-ink text-sm font-semibold print:text-[11px]">
                        {relationLabel(group.relation)}
                      </p>
                      <p className="text-brand-muted text-xs print:text-[10px]">
                        {r.perspectivesEvaluators(group.evaluatorCount)}
                      </p>
                    </div>
                    <span
                      className={`text-lg font-bold tabular-nums print:text-sm ${
                        group.relation === 'SELF' ? 'text-sky-600 dark:text-sky-400' : 'text-brand-primary'
                      }`}
                    >
                      {group.mean !== null ? group.mean.toFixed(2) : r.noDataDash}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Perspective Dot Plot (Full-width fluid SVG chart) */}
          {report.competencies.length > 0 && (
            <section className="print-avoid-break print-card-compact border-brand-border bg-brand-surface rounded-2xl border p-4 shadow-xs sm:p-5">
              <div className="mb-4 print:mb-2">
                <h3 className="text-brand-ink text-base font-semibold print:text-sm">{r.dotPlotTitle}</h3>
                <p className="text-brand-muted text-xs print:text-[10px]">{r.dotPlotSubtitle}</p>
              </div>
              <PerspectiveDotPlot
                competencies={report.competencies}
                scaleMin={report.scaleMin}
                scaleMax={report.scaleMax}
              />
            </section>
          )}

          {/* Johari Window: Self vs Others Perception (individual cards avoid break, list flows naturally) */}
          {report.johariInsights && report.johariInsights.length > 0 && (
            <section className="print-card-compact border-brand-border bg-brand-surface rounded-2xl border p-5 shadow-xs">
              <div className="print-avoid-break flex items-center gap-2">
                <Sparkles className="text-sky-600 size-5 dark:text-sky-400 print:size-4" />
                <div>
                  <h3 className="text-brand-ink text-base font-semibold print:text-sm">{r.johariTitle}</h3>
                  <p className="text-brand-muted text-xs print:text-[10px]">{r.johariSubtitle}</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 print:mt-2.5 print:grid-cols-3 print:gap-2">
                {report.johariInsights.map((item) => {
                  const cardClasses =
                    item.classification === 'BLIND_SPOT'
                      ? 'border-brand-warning/35 bg-brand-warning-bg'
                      : item.classification === 'HIDDEN_STRENGTH'
                        ? 'border-brand-success/35 bg-brand-success-bg'
                        : 'border-brand-border bg-brand-background/60';
                  const titleClasses =
                    item.classification === 'BLIND_SPOT'
                      ? 'text-brand-warning'
                      : item.classification === 'HIDDEN_STRENGTH'
                        ? 'text-brand-success'
                        : 'text-brand-muted';
                  const badgeLabel =
                    item.classification === 'BLIND_SPOT'
                      ? r.johariBlindSpot
                      : item.classification === 'HIDDEN_STRENGTH'
                        ? r.johariHiddenStrength
                        : r.johariAligned;

                  return (
                    <div
                      key={item.competencyId}
                      className={`print-avoid-break rounded-xl border p-3.5 print:p-2 ${cardClasses}`}
                    >
                      <p className={`text-[11px] font-bold uppercase print:text-[9px] ${titleClasses}`}>
                        {badgeLabel}
                      </p>
                      <p className="text-brand-ink mt-1 text-sm font-semibold print:mt-0.5 print:text-xs">
                        {item.competencyName}
                      </p>
                      <p className="text-brand-muted mt-1 text-xs tabular-nums print:mt-0.5 print:text-[10px]">
                        {r.johariDetail(item.selfMean, item.othersMean, item.delta)}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Charts: Radar / Polar Area + Diverging Gap Chart (side-by-side on desktop AND PDF) */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-2 print:grid-cols-2 print:gap-3">
            <div className="print-avoid-break print-card-compact print-svg-compact border-brand-border bg-brand-surface rounded-2xl border p-4 shadow-xs sm:p-5">
              <div className="mb-3 space-y-2.5 print:mb-1.5 print:space-y-1">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="text-brand-ink text-base font-semibold print:text-xs">{r.radarTitle}</h3>
                    <p className="text-brand-muted text-xs print:text-[10px]">
                      {activeChartMode === 'polar' ? r.polarSubtitle : r.radarSubtitle}
                    </p>
                  </div>

                  {supportsPolarToggle && (
                    <div
                      role="group"
                      aria-label={r.chartModeLabel}
                      className="no-print border-brand-border bg-brand-background inline-grid shrink-0 grid-cols-2 rounded-xl border p-0.5"
                    >
                      <button
                        type="button"
                        aria-pressed={activeChartMode === 'radar'}
                        onClick={() => {
                          setChartMode('radar');
                        }}
                        className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                          activeChartMode === 'radar'
                            ? 'bg-brand-primary text-brand-primary-fg shadow-xs'
                            : 'text-brand-muted hover:text-brand-ink'
                        }`}
                      >
                        <Hexagon className="size-3.5" />
                        {r.chartModeRadar}
                      </button>
                      <button
                        type="button"
                        aria-pressed={activeChartMode === 'polar'}
                        onClick={() => {
                          setChartMode('polar');
                        }}
                        className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                          activeChartMode === 'polar'
                            ? 'bg-brand-primary text-brand-primary-fg shadow-xs'
                            : 'text-brand-muted hover:text-brand-ink'
                        }`}
                      >
                        <PieChart className="size-3.5" />
                        {r.chartModePolar}
                      </button>
                    </div>
                  )}
                </div>

                {report.relationGroups.length > 0 && (
                  <div className="no-print flex justify-end">
                    <label htmlFor="radar-overlay-select" className="sr-only">
                      {r.radarOverlayLabel}
                    </label>
                    <select
                      id="radar-overlay-select"
                      value={effectiveOverlayRelation ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (
                          val === 'SELF' ||
                          val === 'MANAGER' ||
                          val === 'PEER' ||
                          val === 'DIRECT_REPORT' ||
                          val === 'OTHER'
                        ) {
                          setOverlayRelation(val);
                        } else {
                          setOverlayRelation(null);
                        }
                      }}
                      className="border-brand-border bg-brand-background text-brand-ink min-h-9 rounded-lg border px-2.5 text-xs font-medium"
                    >
                      <option value="">{r.radarOverlayNone}</option>
                      {report.relationGroups.map((g) => (
                        <option key={g.relation} value={g.relation}>
                          {relationLabel(g.relation)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {activeChartMode === 'polar' ? (
                <PolarAreaChart
                  competencies={report.competencies}
                  scaleMin={report.scaleMin}
                  scaleMax={report.scaleMax}
                  overlayRelation={effectiveOverlayRelation}
                />
              ) : (
                <RadarChart
                  competencies={report.competencies}
                  scaleMin={report.scaleMin}
                  scaleMax={report.scaleMax}
                  overlayRelation={effectiveOverlayRelation}
                />
              )}
            </div>

            <div className="print-avoid-break print-card-compact border-brand-border bg-brand-surface rounded-2xl border p-5 shadow-xs">
              <div className="mb-3 print:mb-1.5">
                <h3 className="text-brand-ink text-base font-semibold print:text-xs">{r.gapChartTitle}</h3>
                <p className="text-brand-muted text-xs print:text-[10px]">{r.gapChartSubtitle}</p>
              </div>
              <GapBarChart competencies={report.competencies} />
            </div>
          </section>

          {/* Level 2: Observable Behaviors Breakdown (grouped by Competency, shown only when behaviors exist) */}
          {report.competencies.some((c) => (c.behaviorMetrics?.length ?? 0) > 0) && (
            <section className="print-card-compact border-brand-border bg-brand-surface rounded-2xl border p-5 shadow-xs">
              <div className="print-avoid-break">
                <h3 className="text-brand-ink text-base font-semibold print:text-sm">
                  {r.behaviorsBreakdownTitle}
                </h3>
                <p className="text-brand-muted mt-0.5 text-xs print:text-[10px]">
                  {r.behaviorsBreakdownSubtitle}
                </p>
              </div>

              <div className="mt-4 space-y-4 print:mt-2 print:space-y-2">
                {report.competencies
                  .filter((comp) => (comp.behaviorMetrics?.length ?? 0) > 0)
                  .map((comp) => (
                    <div key={comp.competencyId} className="space-y-2 print:space-y-1">
                      <div className="print-avoid-break border-brand-border flex flex-wrap items-center justify-between gap-2 border-b pb-1.5 print:pb-1">
                        <h4 className="text-brand-ink text-sm font-semibold print:text-xs">{comp.name}</h4>
                        {comp.targetScore !== undefined && comp.targetScore !== null && (
                          <span className="inline-flex items-center rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-900 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-100 print:text-[10px]">
                            {`${r.behaviorsColTarget} ≥ ${Number.isInteger(comp.targetScore) ? String(comp.targetScore) : comp.targetScore.toFixed(1)}`}
                          </span>
                        )}
                      </div>

                      <div className="space-y-2 print:space-y-1">
                        {(comp.behaviorMetrics ?? []).map((beh) => (
                          <div
                            key={beh.behaviorId}
                            className="print-avoid-break border-brand-border bg-brand-background/50 flex flex-col gap-2 rounded-xl border px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between print:flex-row print:items-center print:justify-between print:px-2.5 print:py-1.5"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-brand-ink text-xs font-medium sm:text-sm print:text-[11px]">
                                {beh.behaviorName}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums sm:shrink-0 print:gap-1 print:text-[10px]">
                              <span className="border-brand-primary/30 bg-brand-accent-soft text-brand-accent-text inline-flex items-center rounded-full border px-2 py-0.5 font-bold">
                                {`${r.behaviorsColScore360}: ${beh.weightedMean !== null ? beh.weightedMean.toFixed(2) : '—'}`}
                              </span>
                              {beh.selfMean !== null && (
                                <span className="inline-flex items-center rounded-full border border-cyan-300 bg-cyan-50 px-2 py-0.5 text-cyan-900 dark:border-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-100">
                                  {`${r.behaviorsColSelf}: ${beh.selfMean.toFixed(2)}`}
                                </span>
                              )}
                              {beh.orgMean !== null && (
                                <span className="border-brand-border bg-brand-surface text-brand-muted inline-flex items-center rounded-full border px-2 py-0.5">
                                  {`${r.behaviorsColOrg}: ${beh.orgMean.toFixed(2)}`}
                                </span>
                              )}
                              {beh.targetScore !== null && (
                                <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100">
                                  {`${r.behaviorsColTarget}: ${Number.isInteger(beh.targetScore) ? String(beh.targetScore) : beh.targetScore.toFixed(1)}`}
                                </span>
                              )}
                              {beh.meetsTarget !== null && (
                                <span
                                  className={`inline-flex items-center rounded-full border px-2 py-0.5 font-bold ${
                                    beh.meetsTarget
                                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-100'
                                      : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100'
                                  }`}
                                >
                                  {beh.meetsTarget ? r.behaviorMeetsTarget : r.behaviorBelowTarget}
                                  {beh.deltaVsTarget !== null
                                    ? ` (${beh.deltaVsTarget >= 0 ? '+' : ''}${beh.deltaVsTarget.toFixed(2)})`
                                    : ''}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
              </div>
            </section>
          )}

          {/* Perspective Divergence Alerts */}
          {report.perspectiveAlerts.length > 0 && (
            <section className="print-card-compact border-brand-border bg-brand-surface rounded-2xl border p-5 shadow-xs">
              <div className="print-avoid-break flex items-center gap-2">
                <Compass className="text-brand-warning size-5 print:size-4" />
                <div>
                  <h3 className="text-brand-ink text-base font-semibold print:text-sm">
                    {r.divergenceTitle}
                  </h3>
                  <p className="text-brand-muted text-xs print:text-[10px]">{r.divergenceSubtitle}</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 print:mt-2 print:grid-cols-2 print:gap-2">
                {report.perspectiveAlerts.map((alert) => {
                  const isUpward = alert.type === 'UPWARD_BIAS';
                  return (
                    <div
                      key={`${alert.type}:${alert.competencyId}`}
                      className={`print-avoid-break rounded-xl border p-4 print:p-2.5 ${
                        isUpward
                          ? 'border-brand-warning/30 bg-brand-warning-bg'
                          : 'border-brand-primary/30 bg-brand-accent-soft'
                      }`}
                    >
                      <p
                        className={`text-xs font-bold uppercase print:text-[10px] ${
                          isUpward ? 'text-brand-warning' : 'text-brand-accent-text'
                        }`}
                      >
                        {isUpward ? r.divergenceUpwardBiasTitle : r.divergenceHiddenTalentTitle}
                      </p>
                      <p className="text-brand-ink mt-1 text-sm font-semibold print:mt-0.5 print:text-xs">
                        {alert.competencyName}
                      </p>
                      <p className="text-brand-muted mt-1 text-xs print:mt-0.5 print:text-[10px]">
                        {r.divergenceDetail(alert.managerMean, alert.teamMean, alert.delta)}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Deterministic PDI Insights (kept intact on PDF print) */}
          {report.developmentInsights.length > 0 && (
            <section className="print-avoid-break print-card-compact border-brand-border bg-brand-surface rounded-2xl border p-5 shadow-xs">
              <div className="print-avoid-break flex items-center gap-2">
                <Lightbulb className="text-brand-primary size-5 print:size-4" />
                <div>
                  <h3 className="text-brand-ink text-base font-semibold print:text-sm">{r.pdiTitle}</h3>
                  <p className="text-brand-muted text-xs print:text-[10px]">{r.pdiSubtitle}</p>
                </div>
              </div>
              <ul className="mt-4 space-y-2.5 print:mt-2.5 print:space-y-1.5">
                {report.developmentInsights.map((insight, idx) => (
                  <li
                    key={`${insight.code}:${insight.competencyId}:${String(idx)}`}
                    className="print-avoid-break border-brand-border bg-brand-background/50 text-brand-ink flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm print:px-2 print:py-1 print:text-[10.5px] print:leading-tight"
                  >
                    <CheckCircle2 className="text-brand-primary mt-0.5 size-4 shrink-0 print:size-3.5" />
                    <span>{formatPdiInsight(insight, johariByCompetency)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Behavior Ranking: Top 3 Strengths & Top 3 Opportunities (side-by-side on desktop AND PDF) */}
          <section className="grid grid-cols-1 gap-6 md:grid-cols-2 print:grid-cols-2 print:gap-3">
            <div className="print-card-compact border-brand-border bg-brand-surface rounded-2xl border p-5 shadow-xs">
              <h3 className="print-avoid-break text-brand-ink flex items-center gap-2 text-base font-semibold print:text-sm">
                <TrendingUp className="text-brand-success size-5 print:size-4" />
                {r.topStrengthsTitle}
              </h3>
              <ol className="mt-4 space-y-3 print:mt-2 print:space-y-1.5">
                {report.topStrengths.map((item, idx) => (
                  <li
                    key={item.questionId}
                    className="print-avoid-break border-brand-success/25 bg-brand-success-bg/50 rounded-xl border p-3.5 print:p-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-brand-success text-[11px] font-semibold uppercase print:text-[9px]">
                          {`#${String(idx + 1)} · ${item.competencyName}`}
                        </p>
                        <p className="text-brand-ink mt-1 text-sm font-medium print:mt-0.5 print:text-[11px] print:leading-snug">
                          {item.prompt}
                        </p>
                      </div>
                      <span className="bg-brand-success-bg text-brand-success border-brand-success/30 shrink-0 rounded-lg border px-2.5 py-1 text-sm font-bold print:px-1.5 print:py-0.5 print:text-xs">
                        {item.mean.toFixed(2)}
                      </span>
                    </div>
                    <p className="text-brand-muted mt-2 text-xs print:mt-1 print:text-[10px]">
                      {item.orgMean !== null && item.delta !== null
                        ? `${r.behaviorOrgCompare(item.orgMean, item.delta)} · σ ${item.stdDev.toFixed(2)}`
                        : `σ ${item.stdDev.toFixed(2)}`}
                    </p>
                  </li>
                ))}
              </ol>
            </div>

            <div className="print-card-compact border-brand-border bg-brand-surface rounded-2xl border p-5 shadow-xs">
              <h3 className="print-avoid-break text-brand-ink flex items-center gap-2 text-base font-semibold print:text-sm">
                <TrendingDown className="text-brand-warning size-5 print:size-4" />
                {r.topOpportunitiesTitle}
              </h3>
              <ol className="mt-4 space-y-3 print:mt-2 print:space-y-1.5">
                {report.topOpportunities.map((item, idx) => (
                  <li
                    key={item.questionId}
                    className="print-avoid-break border-brand-warning/25 bg-brand-warning-bg/50 rounded-xl border p-3.5 print:p-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-brand-warning text-[11px] font-semibold uppercase print:text-[9px]">
                          {`#${String(idx + 1)} · ${item.competencyName}`}
                        </p>
                        <p className="text-brand-ink mt-1 text-sm font-medium print:mt-0.5 print:text-[11px] print:leading-snug">
                          {item.prompt}
                        </p>
                      </div>
                      <span className="bg-brand-warning-bg text-brand-warning border-brand-warning/30 shrink-0 rounded-lg border px-2.5 py-1 text-sm font-bold print:px-1.5 print:py-0.5 print:text-xs">
                        {item.mean.toFixed(2)}
                      </span>
                    </div>
                    <p className="text-brand-muted mt-2 text-xs print:mt-1 print:text-[10px]">
                      {item.orgMean !== null && item.delta !== null
                        ? `${r.behaviorOrgCompare(item.orgMean, item.delta)} · σ ${item.stdDev.toFixed(2)}`
                        : `σ ${item.stdDev.toFixed(2)}`}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          {/* Anonymous Qualitative Feedback (individual blocks avoid break; whole section flows naturally) */}
          {report.qualitativeFeedback.length > 0 && (
            <section className="print-card-compact print-qualitative border-brand-border bg-brand-surface rounded-2xl border p-5 shadow-xs">
              <div className="print-avoid-break flex items-center gap-2">
                <MessageSquareQuote className="text-brand-primary size-5 print:size-4" />
                <div>
                  <h3 className="text-brand-ink text-base font-semibold print:text-sm">
                    {r.qualitativeTitle}
                  </h3>
                  <p className="text-brand-muted text-xs print:text-[10px]">{r.qualitativeSubtitle}</p>
                </div>
              </div>

              <div className="mt-4 space-y-4 print:mt-2 print:space-y-2.5">
                {report.qualitativeFeedback.map((group) => (
                  <div key={group.questionId} className="space-y-2 print:space-y-1">
                    <p className="print-avoid-break text-brand-ink text-sm font-semibold print:text-xs">
                      {group.prompt}
                    </p>
                    {group.comments.length === 0 ? (
                      <p className="text-brand-muted text-xs italic print:text-[10px]">
                        {r.qualitativeEmpty}
                      </p>
                    ) : (
                      <ul className="space-y-2 print:space-y-1">
                        {group.comments.map((comment, idx) => (
                          <li
                            key={`${group.questionId}:${String(idx)}`}
                            className="print-avoid-break border-brand-border bg-brand-background/50 text-brand-ink border-l-brand-primary rounded-xl border border-l-4 px-4 py-3 text-sm leading-relaxed print:px-2 print:py-1 print:text-[10.5px] print:leading-tight"
                          >
                            {`“${comment}”`}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Confidentiality Footer */}
          <p className="text-brand-muted border-brand-border border-t pt-4 text-center text-xs print:pt-2 print:text-[10px]">
            {r.confidentialFooter}
          </p>
        </>
      )}
    </div>
  );
}

interface AdminReportsSectionProps {
  readonly brandBadgeText?: string | undefined;
}

export function AdminReportsSection({ brandBadgeText = '360' }: AdminReportsSectionProps = {}) {
  const r = es.admin.reports;
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [selectedDepartment, setSelectedDepartment] = useState<string>('');
  const [anonymityThreshold, setAnonymityThreshold] = useState<AnonymityThresholdDto>(3);
  const [selectedEvaluateeId, setSelectedEvaluateeId] = useState<string | null>(null);

  const projectsQuery = useQuery({
    queryKey: ['admin-projects'],
    queryFn: () => apiClient.fetchAdminProjects(),
  });

  const projects = useMemo(() => projectsQuery.data?.projects ?? [], [projectsQuery.data]);

  const effectiveProjectId = useMemo(() => {
    if (selectedProjectId && projects.some((p) => p.id === selectedProjectId)) {
      return selectedProjectId;
    }
    return projects[0]?.id ?? '';
  }, [projects, selectedProjectId]);

  const projectReportQuery = useQuery({
    queryKey: ['admin-project-report', effectiveProjectId, anonymityThreshold, selectedDepartment],
    queryFn: () =>
      apiClient.fetchProjectReport(effectiveProjectId, anonymityThreshold, selectedDepartment || undefined),
    enabled: effectiveProjectId.length > 0 && selectedEvaluateeId === null,
  });

  const individualReportQuery = useQuery({
    queryKey: ['admin-individual-report', effectiveProjectId, selectedEvaluateeId, anonymityThreshold],
    queryFn: () =>
      apiClient.fetchIndividualReport(effectiveProjectId, selectedEvaluateeId ?? '', anonymityThreshold),
    enabled: effectiveProjectId.length > 0 && selectedEvaluateeId !== null,
  });

  const availableDepartments = projectReportQuery.data?.availableDepartments ?? [];
  const showDepartmentFilter =
    selectedEvaluateeId === null && (availableDepartments.length > 0 || selectedDepartment.length > 0);

  if (projectsQuery.isLoading) {
    return (
      <div className="border-brand-border bg-brand-surface text-brand-muted flex items-center justify-center gap-2 rounded-2xl border p-8 text-sm">
        <Loader2 className="size-4 animate-spin" />
        {r.loadingProject}
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <div className="border-brand-border bg-brand-surface rounded-2xl border p-8 text-center">
        <BarChart3 className="text-brand-muted mx-auto size-10" />
        <p className="text-brand-ink mt-3 text-sm font-semibold">{r.noProjects}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 print:space-y-0">
      {/* Controls Bar (hidden on PDF print) */}
      <section className="no-print border-brand-border bg-brand-surface space-y-3 rounded-2xl border p-4 shadow-xs">
        <div
          className={`grid grid-cols-1 gap-3 ${showDepartmentFilter ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}
        >
          <div>
            <label
              htmlFor="reports-project-select"
              className="text-brand-muted mb-1 block text-xs font-medium"
            >
              {r.projectSelectorLabel}
            </label>
            <select
              id="reports-project-select"
              value={effectiveProjectId}
              onChange={(e) => {
                setSelectedProjectId(e.target.value);
                setSelectedDepartment('');
                setSelectedEvaluateeId(null);
              }}
              className="border-brand-border bg-brand-background text-brand-ink min-h-11 w-full rounded-xl border px-3 text-sm font-medium"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {showDepartmentFilter && (
            <div>
              <label
                htmlFor="reports-department-select"
                className="text-brand-muted mb-1 block text-xs font-medium"
              >
                {r.departmentFilterLabel}
              </label>
              <select
                id="reports-department-select"
                value={selectedDepartment}
                onChange={(e) => {
                  setSelectedDepartment(e.target.value);
                }}
                className="border-brand-border bg-brand-background text-brand-ink min-h-11 w-full rounded-xl border px-3 text-sm font-medium"
              >
                <option value="">{r.departmentFilterAll}</option>
                {availableDepartments.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label
              htmlFor="reports-anonymity-select"
              className="text-brand-muted mb-1 block text-xs font-medium"
            >
              {r.anonymityLabel}
            </label>
            <select
              id="reports-anonymity-select"
              value={String(anonymityThreshold)}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                if (parsed === 1 || parsed === 2 || parsed === 3) {
                  setAnonymityThreshold(parsed);
                }
              }}
              className="border-brand-border bg-brand-background text-brand-ink min-h-11 w-full rounded-xl border px-3 text-sm font-medium"
            >
              <option value="3">{r.anonymityOptions[3]}</option>
              <option value="2">{r.anonymityOptions[2]}</option>
              <option value="1">{r.anonymityOptions[1]}</option>
            </select>
          </div>
        </div>

        {anonymityThreshold < 3 && (
          <div
            role="status"
            className="border-brand-warning/30 bg-brand-warning-bg text-brand-warning flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>{r.anonymityLowWarning}</span>
          </div>
        )}
      </section>

      {/* Main Content: Individual View OR Organizational Dashboard */}
      {selectedEvaluateeId !== null ? (
        individualReportQuery.isLoading ? (
          <div className="border-brand-border bg-brand-surface text-brand-muted flex items-center justify-center gap-2 rounded-2xl border p-10 text-sm">
            <Loader2 className="size-4 animate-spin" />
            {r.loadingIndividual}
          </div>
        ) : individualReportQuery.isError || !individualReportQuery.data ? (
          <div className="border-brand-danger/30 bg-brand-danger-bg text-brand-danger flex flex-col items-start gap-3 rounded-2xl border p-5 text-sm">
            <div className="flex items-center gap-2 font-medium">
              <AlertCircle className="size-4 shrink-0" />
              <span>
                {individualReportQuery.error instanceof ApiClientError
                  ? individualReportQuery.error.message
                  : r.loadError}
              </span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedEvaluateeId(null);
                }}
                className="border-brand-border bg-brand-surface text-brand-ink min-h-10 rounded-xl border px-3.5 text-xs font-medium"
              >
                {r.backToSummary}
              </button>
              <button
                type="button"
                onClick={() => {
                  void individualReportQuery.refetch();
                }}
                className="bg-brand-primary text-brand-primary-fg min-h-10 rounded-xl px-3.5 text-xs font-medium"
              >
                {r.retry}
              </button>
            </div>
          </div>
        ) : (
          <IndividualReportView
            report={individualReportQuery.data}
            brandBadgeText={brandBadgeText}
            onBack={() => {
              setSelectedEvaluateeId(null);
            }}
          />
        )
      ) : projectReportQuery.isLoading ? (
        <div className="border-brand-border bg-brand-surface text-brand-muted flex items-center justify-center gap-2 rounded-2xl border p-10 text-sm">
          <Loader2 className="size-4 animate-spin" />
          {r.loadingProject}
        </div>
      ) : projectReportQuery.isError || !projectReportQuery.data ? (
        <div className="border-brand-danger/30 bg-brand-danger-bg text-brand-danger flex items-center justify-between gap-3 rounded-2xl border p-5 text-sm">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>
              {projectReportQuery.error instanceof ApiClientError
                ? projectReportQuery.error.message
                : r.loadError}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              void projectReportQuery.refetch();
            }}
            className="border-brand-danger/40 bg-brand-surface text-brand-danger min-h-10 rounded-xl border px-3.5 text-xs font-medium"
          >
            {r.retry}
          </button>
        </div>
      ) : (
        <OrganizationalDashboard
          report={projectReportQuery.data}
          brandBadgeText={brandBadgeText}
          onSelectEvaluatee={(id) => {
            setSelectedEvaluateeId(id);
          }}
        />
      )}
    </div>
  );
}
