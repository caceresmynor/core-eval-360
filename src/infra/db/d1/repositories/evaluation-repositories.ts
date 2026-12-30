import { and, asc, eq, inArray, sql } from 'drizzle-orm';

import type {
  CreateAssignmentRecord,
  CreateProjectRecord,
  IAnswerRepository,
  IAssignmentRepository,
  IProjectRepository,
  UpdateProjectRecord,
  UpsertAnswerRecord,
} from '../../../../domain/ports/repositories';
import type { Answer, Assignment, Project } from '../../../../shared/entities';
import type { AssignmentRelationship, AssignmentStatus, ProjectStatus } from '../../../../shared/types';
import type { D1Drizzle } from '../client';
import { answers, assignments, projects } from '../schema.sqlite';

function toProject(row: typeof projects.$inferSelect): Project {
  return {
    id: row.id,
    tenantId: row.tenantId,
    name: row.name,
    description: row.description,
    status: row.status as ProjectStatus,
    weightsJson: row.weightsJson,
    scaleLabelsJson: row.scaleLabelsJson,
    benchmarkGroup: row.benchmarkGroup,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toAssignment(row: typeof assignments.$inferSelect): Assignment {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    evaluatorId: row.evaluatorId,
    evaluateeId: row.evaluateeId,
    relationship: row.relationship as AssignmentRelationship,
    status: row.status as AssignmentStatus,
    completedAt: row.completedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toAnswer(row: typeof answers.$inferSelect): Answer {
  return {
    id: row.id,
    tenantId: row.tenantId,
    assignmentId: row.assignmentId,
    questionId: row.questionId,
    ratingValue: row.ratingValue,
    textValue: row.textValue,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class D1ProjectRepository implements IProjectRepository {
  private readonly db: D1Drizzle;

  constructor(db: D1Drizzle) {
    this.db = db;
  }

  async findById(tenantId: string, id: string): Promise<Project | null> {
    const rows = await this.db
      .select()
      .from(projects)
      .where(and(eq(projects.tenantId, tenantId), eq(projects.id, id)))
      .limit(1);
    return rows[0] ? toProject(rows[0]) : null;
  }

  async findByName(tenantId: string, name: string): Promise<Project | null> {
    const rows = await this.db
      .select()
      .from(projects)
      .where(and(eq(projects.tenantId, tenantId), eq(projects.name, name.trim())))
      .limit(1);
    return rows[0] ? toProject(rows[0]) : null;
  }

  async listByTenant(tenantId: string): Promise<readonly Project[]> {
    const rows = await this.db
      .select()
      .from(projects)
      .where(eq(projects.tenantId, tenantId))
      .orderBy(asc(projects.createdAt));
    return rows.map(toProject);
  }

  async create(input: CreateProjectRecord): Promise<Project> {
    const record: typeof projects.$inferInsert = {
      id: input.id,
      tenantId: input.tenantId,
      name: input.name.trim(),
      description: input.description ?? null,
      status: input.status ?? 'ACTIVE',
      weightsJson: input.weightsJson ?? null,
      scaleLabelsJson: input.scaleLabelsJson ?? null,
      benchmarkGroup: input.benchmarkGroup ?? null,
      startsAt: input.startsAt ?? null,
      endsAt: input.endsAt ?? null,
      createdAt: input.now,
      updatedAt: input.now,
    };
    const rows = await this.db.insert(projects).values(record).returning();
    const created = rows[0];
    if (!created) throw new Error('Failed to create project');
    return toProject(created);
  }

  async update(tenantId: string, id: string, input: UpdateProjectRecord): Promise<Project | null> {
    const patch: Partial<typeof projects.$inferInsert> = {
      updatedAt: input.now,
    };
    if (input.name !== undefined) patch.name = input.name.trim();
    if (input.description !== undefined) patch.description = input.description;
    if (input.status !== undefined) patch.status = input.status;
    if (input.weightsJson !== undefined) patch.weightsJson = input.weightsJson;
    if (input.scaleLabelsJson !== undefined) patch.scaleLabelsJson = input.scaleLabelsJson;
    if (input.benchmarkGroup !== undefined) patch.benchmarkGroup = input.benchmarkGroup;

    const rows = await this.db
      .update(projects)
      .set(patch)
      .where(and(eq(projects.tenantId, tenantId), eq(projects.id, id)))
      .returning();
    return rows[0] ? toProject(rows[0]) : null;
  }

  async updateStatus(
    tenantId: string,
    id: string,
    status: ProjectStatus,
    now: number,
  ): Promise<Project | null> {
    const rows = await this.db
      .update(projects)
      .set({ status, updatedAt: now })
      .where(and(eq(projects.tenantId, tenantId), eq(projects.id, id)))
      .returning();
    return rows[0] ? toProject(rows[0]) : null;
  }

  async delete(tenantId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(projects)
      .where(and(eq(projects.tenantId, tenantId), eq(projects.id, id)))
      .returning({ id: projects.id });
    return rows.length > 0;
  }
}

export class D1AssignmentRepository implements IAssignmentRepository {
  private readonly db: D1Drizzle;

  constructor(db: D1Drizzle) {
    this.db = db;
  }

  async findById(tenantId: string, id: string): Promise<Assignment | null> {
    const rows = await this.db
      .select()
      .from(assignments)
      .where(and(eq(assignments.tenantId, tenantId), eq(assignments.id, id)))
      .limit(1);
    return rows[0] ? toAssignment(rows[0]) : null;
  }

  async findByNaturalKey(
    tenantId: string,
    projectId: string,
    evaluatorId: string,
    evaluateeId: string,
  ): Promise<Assignment | null> {
    const rows = await this.db
      .select()
      .from(assignments)
      .where(
        and(
          eq(assignments.tenantId, tenantId),
          eq(assignments.projectId, projectId),
          eq(assignments.evaluatorId, evaluatorId),
          eq(assignments.evaluateeId, evaluateeId),
        ),
      )
      .limit(1);
    return rows[0] ? toAssignment(rows[0]) : null;
  }

  async listByTenant(tenantId: string): Promise<readonly Assignment[]> {
    const rows = await this.db
      .select()
      .from(assignments)
      .where(eq(assignments.tenantId, tenantId))
      .orderBy(asc(assignments.createdAt));
    return rows.map(toAssignment);
  }

  async listByProject(tenantId: string, projectId: string): Promise<readonly Assignment[]> {
    const rows = await this.db
      .select()
      .from(assignments)
      .where(and(eq(assignments.tenantId, tenantId), eq(assignments.projectId, projectId)))
      .orderBy(asc(assignments.createdAt));
    return rows.map(toAssignment);
  }

  async listByEvaluator(tenantId: string, evaluatorId: string): Promise<readonly Assignment[]> {
    const rows = await this.db
      .select()
      .from(assignments)
      .where(and(eq(assignments.tenantId, tenantId), eq(assignments.evaluatorId, evaluatorId)))
      .orderBy(asc(assignments.createdAt));
    return rows.map(toAssignment);
  }

  async create(input: CreateAssignmentRecord): Promise<Assignment> {
    const record: typeof assignments.$inferInsert = {
      id: input.id,
      tenantId: input.tenantId,
      projectId: input.projectId,
      evaluatorId: input.evaluatorId,
      evaluateeId: input.evaluateeId,
      relationship: input.relationship ?? 'PEER',
      status: input.status ?? 'PENDING',
      completedAt: null,
      createdAt: input.now,
      updatedAt: input.now,
    };
    const rows = await this.db.insert(assignments).values(record).returning();
    const created = rows[0];
    if (!created) throw new Error('Failed to create assignment');
    return toAssignment(created);
  }

  async markCompleted(tenantId: string, id: string, completedAt: number): Promise<Assignment | null> {
    const rows = await this.db
      .update(assignments)
      .set({ status: 'COMPLETED', completedAt, updatedAt: completedAt })
      .where(and(eq(assignments.tenantId, tenantId), eq(assignments.id, id)))
      .returning();
    return rows[0] ? toAssignment(rows[0]) : null;
  }

  async delete(tenantId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(assignments)
      .where(and(eq(assignments.tenantId, tenantId), eq(assignments.id, id)))
      .returning({ id: assignments.id });
    return rows.length > 0;
  }
}

export class D1AnswerRepository implements IAnswerRepository {
  private readonly db: D1Drizzle;

  constructor(db: D1Drizzle) {
    this.db = db;
  }

  async findById(tenantId: string, id: string): Promise<Answer | null> {
    const rows = await this.db
      .select()
      .from(answers)
      .where(and(eq(answers.tenantId, tenantId), eq(answers.id, id)))
      .limit(1);
    return rows[0] ? toAnswer(rows[0]) : null;
  }

  async listByAssignment(tenantId: string, assignmentId: string): Promise<readonly Answer[]> {
    const rows = await this.db
      .select()
      .from(answers)
      .where(and(eq(answers.tenantId, tenantId), eq(answers.assignmentId, assignmentId)))
      .orderBy(asc(answers.createdAt));
    return rows.map(toAnswer);
  }

  async listByAssignmentIds(tenantId: string, assignmentIds: readonly string[]): Promise<readonly Answer[]> {
    if (assignmentIds.length === 0) return [];
    const uniqueIds = [...new Set(assignmentIds)];
    const rows = await this.db
      .select()
      .from(answers)
      .where(and(eq(answers.tenantId, tenantId), inArray(answers.assignmentId, uniqueIds)))
      .orderBy(asc(answers.createdAt));
    return rows.map(toAnswer);
  }

  async countByQuestionIds(
    tenantId: string,
    questionIds: readonly string[],
  ): Promise<ReadonlyMap<string, number>> {
    const result = new Map<string, number>();
    if (questionIds.length === 0) return result;
    const uniqueIds = [...new Set(questionIds)];
    const rows = await this.db
      .select({
        questionId: answers.questionId,
        total: sql<number>`count(*)`,
      })
      .from(answers)
      .where(and(eq(answers.tenantId, tenantId), inArray(answers.questionId, uniqueIds)))
      .groupBy(answers.questionId);
    for (const row of rows) {
      result.set(row.questionId, row.total);
    }
    return result;
  }

  async upsert(input: UpsertAnswerRecord): Promise<Answer> {
    const existing = await this.db
      .select()
      .from(answers)
      .where(
        and(
          eq(answers.tenantId, input.tenantId),
          eq(answers.assignmentId, input.assignmentId),
          eq(answers.questionId, input.questionId),
        ),
      )
      .limit(1);

    if (existing[0]) {
      const updated = await this.db
        .update(answers)
        .set({
          ratingValue: input.ratingValue ?? null,
          textValue: input.textValue ?? null,
          updatedAt: input.now,
        })
        .where(and(eq(answers.tenantId, input.tenantId), eq(answers.id, existing[0].id)))
        .returning();
      const row = updated[0];
      if (!row) throw new Error('Failed to update answer');
      return toAnswer(row);
    }

    const record: typeof answers.$inferInsert = {
      id: input.id,
      tenantId: input.tenantId,
      assignmentId: input.assignmentId,
      questionId: input.questionId,
      ratingValue: input.ratingValue ?? null,
      textValue: input.textValue ?? null,
      createdAt: input.now,
      updatedAt: input.now,
    };
    const rows = await this.db.insert(answers).values(record).returning();
    const created = rows[0];
    if (!created) throw new Error('Failed to create answer');
    return toAnswer(created);
  }

  async deleteByAssignment(tenantId: string, assignmentId: string): Promise<number> {
    const rows = await this.db
      .delete(answers)
      .where(and(eq(answers.tenantId, tenantId), eq(answers.assignmentId, assignmentId)))
      .returning({ id: answers.id });
    return rows.length;
  }
}
