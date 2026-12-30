import { and, eq, isNotNull, ne, sql } from 'drizzle-orm';

import type { HistoricalCompetencySample, IBenchmarkRepository } from '../../../../domain/ports/repositories';
import type { D1Drizzle } from '../client';
import { answers, assignments, competencies, projects, questions } from '../schema.sqlite';

/**
 * Anonymous historical benchmark adapter (CONSULT-01).
 *
 * Security & privacy contract:
 * - Queries ONLY completed third-party ratings (`relationship != 'SELF'`) across projects
 *   explicitly tagged with the exact same `benchmark_group`.
 * - Returns ONLY aggregated numeric means grouped by `(projectId, evaluateeId, normalizedCompetencyName)`.
 * - NEVER selects or returns tenant names, user names, emails, or open-text answers.
 */
export class D1BenchmarkRepository implements IBenchmarkRepository {
  private readonly db: D1Drizzle;

  constructor(db: D1Drizzle) {
    this.db = db;
  }

  async listSamplesByBenchmarkGroup(benchmarkGroup: string): Promise<readonly HistoricalCompetencySample[]> {
    const trimmed = benchmarkGroup.trim();
    if (trimmed.length === 0) return [];

    const normalizedNameExpr = sql<string>`lower(trim(${competencies.name}))`;
    const avgScoreExpr = sql<number>`avg(${answers.ratingValue})`;

    const rows = await this.db
      .select({
        projectKey: assignments.projectId,
        evaluateeKey: assignments.evaluateeId,
        normalizedCompetencyName: normalizedNameExpr,
        meanScore: avgScoreExpr,
      })
      .from(answers)
      .innerJoin(assignments, eq(answers.assignmentId, assignments.id))
      .innerJoin(projects, eq(assignments.projectId, projects.id))
      .innerJoin(questions, eq(answers.questionId, questions.id))
      .innerJoin(competencies, eq(questions.competencyId, competencies.id))
      .where(
        and(
          eq(projects.benchmarkGroup, trimmed),
          eq(assignments.status, 'COMPLETED'),
          ne(assignments.relationship, 'SELF'),
          eq(questions.type, 'RATING'),
          isNotNull(answers.ratingValue),
        ),
      )
      .groupBy(assignments.projectId, assignments.evaluateeId, normalizedNameExpr);

    return rows
      .filter((r) => typeof r.meanScore === 'number' && Number.isFinite(r.meanScore))
      .map((r) => ({
        projectKey: r.projectKey,
        evaluateeKey: r.evaluateeKey,
        normalizedCompetencyName: r.normalizedCompetencyName,
        meanScore: r.meanScore,
      }));
  }
}
