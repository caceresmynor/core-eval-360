import { and, asc, eq } from 'drizzle-orm';

import type {
  CreateCompetencyRecord,
  CreateQuestionRecord,
  ICompetencyRepository,
  IQuestionRepository,
  UpdateCompetencyRecord,
  UpdateQuestionRecord,
} from '../../../../domain/ports/repositories';
import type { Competency, Question } from '../../../../shared/entities';
import type { QuestionType } from '../../../../shared/types';
import type { D1Drizzle } from '../client';
import { competencies, questions } from '../schema.sqlite';

function toCompetency(row: typeof competencies.$inferSelect): Competency {
  return {
    id: row.id,
    tenantId: row.tenantId,
    name: row.name,
    description: row.description,
    displayOrder: row.displayOrder,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toQuestion(row: typeof questions.$inferSelect): Question {
  return {
    id: row.id,
    tenantId: row.tenantId,
    competencyId: row.competencyId,
    prompt: row.prompt,
    type: row.type as QuestionType,
    scaleMin: row.scaleMin,
    scaleMax: row.scaleMax,
    isRequired: row.isRequired === 1,
    displayOrder: row.displayOrder,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class D1CompetencyRepository implements ICompetencyRepository {
  private readonly db: D1Drizzle;

  constructor(db: D1Drizzle) {
    this.db = db;
  }

  async findById(tenantId: string, id: string): Promise<Competency | null> {
    const rows = await this.db
      .select()
      .from(competencies)
      .where(and(eq(competencies.tenantId, tenantId), eq(competencies.id, id)))
      .limit(1);
    return rows[0] ? toCompetency(rows[0]) : null;
  }

  async findByName(tenantId: string, name: string): Promise<Competency | null> {
    const rows = await this.db
      .select()
      .from(competencies)
      .where(and(eq(competencies.tenantId, tenantId), eq(competencies.name, name.trim())))
      .limit(1);
    return rows[0] ? toCompetency(rows[0]) : null;
  }

  async listByTenant(tenantId: string): Promise<readonly Competency[]> {
    const rows = await this.db
      .select()
      .from(competencies)
      .where(eq(competencies.tenantId, tenantId))
      .orderBy(asc(competencies.displayOrder), asc(competencies.name));
    return rows.map(toCompetency);
  }

  async create(input: CreateCompetencyRecord): Promise<Competency> {
    const record: typeof competencies.$inferInsert = {
      id: input.id,
      tenantId: input.tenantId,
      name: input.name.trim(),
      description: input.description ?? null,
      displayOrder: input.displayOrder ?? 0,
      createdAt: input.now,
      updatedAt: input.now,
    };
    const rows = await this.db.insert(competencies).values(record).returning();
    const created = rows[0];
    if (!created) throw new Error('Failed to create competency');
    return toCompetency(created);
  }

  async update(tenantId: string, id: string, input: UpdateCompetencyRecord): Promise<Competency | null> {
    const patch: Partial<typeof competencies.$inferInsert> = {
      updatedAt: input.now,
    };
    if (input.name !== undefined) patch.name = input.name.trim();
    if (input.description !== undefined) patch.description = input.description;
    if (input.displayOrder !== undefined) patch.displayOrder = input.displayOrder;

    const rows = await this.db
      .update(competencies)
      .set(patch)
      .where(and(eq(competencies.tenantId, tenantId), eq(competencies.id, id)))
      .returning();
    return rows[0] ? toCompetency(rows[0]) : null;
  }

  async delete(tenantId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(competencies)
      .where(and(eq(competencies.tenantId, tenantId), eq(competencies.id, id)))
      .returning({ id: competencies.id });
    return rows.length > 0;
  }
}

export class D1QuestionRepository implements IQuestionRepository {
  private readonly db: D1Drizzle;

  constructor(db: D1Drizzle) {
    this.db = db;
  }

  async findById(tenantId: string, id: string): Promise<Question | null> {
    const rows = await this.db
      .select()
      .from(questions)
      .where(and(eq(questions.tenantId, tenantId), eq(questions.id, id)))
      .limit(1);
    return rows[0] ? toQuestion(rows[0]) : null;
  }

  async findByPrompt(tenantId: string, competencyId: string, prompt: string): Promise<Question | null> {
    const rows = await this.db
      .select()
      .from(questions)
      .where(
        and(
          eq(questions.tenantId, tenantId),
          eq(questions.competencyId, competencyId),
          eq(questions.prompt, prompt.trim()),
        ),
      )
      .limit(1);
    return rows[0] ? toQuestion(rows[0]) : null;
  }

  async listByTenant(tenantId: string): Promise<readonly Question[]> {
    const rows = await this.db
      .select()
      .from(questions)
      .where(eq(questions.tenantId, tenantId))
      .orderBy(asc(questions.displayOrder));
    return rows.map(toQuestion);
  }

  async listByCompetency(tenantId: string, competencyId: string): Promise<readonly Question[]> {
    const rows = await this.db
      .select()
      .from(questions)
      .where(and(eq(questions.tenantId, tenantId), eq(questions.competencyId, competencyId)))
      .orderBy(asc(questions.displayOrder));
    return rows.map(toQuestion);
  }

  async create(input: CreateQuestionRecord): Promise<Question> {
    const record: typeof questions.$inferInsert = {
      id: input.id,
      tenantId: input.tenantId,
      competencyId: input.competencyId,
      prompt: input.prompt.trim(),
      type: input.type,
      scaleMin: input.scaleMin ?? 1,
      scaleMax: input.scaleMax ?? 7,
      isRequired: input.isRequired === false ? 0 : 1,
      displayOrder: input.displayOrder ?? 0,
      createdAt: input.now,
      updatedAt: input.now,
    };
    const rows = await this.db.insert(questions).values(record).returning();
    const created = rows[0];
    if (!created) throw new Error('Failed to create question');
    return toQuestion(created);
  }

  async update(tenantId: string, id: string, input: UpdateQuestionRecord): Promise<Question | null> {
    const patch: Partial<typeof questions.$inferInsert> = {
      updatedAt: input.now,
    };
    if (input.prompt !== undefined) patch.prompt = input.prompt.trim();
    if (input.type !== undefined) patch.type = input.type;
    if (input.scaleMin !== undefined) patch.scaleMin = input.scaleMin;
    if (input.scaleMax !== undefined) patch.scaleMax = input.scaleMax;
    if (input.isRequired !== undefined) patch.isRequired = input.isRequired ? 1 : 0;
    if (input.displayOrder !== undefined) patch.displayOrder = input.displayOrder;

    const rows = await this.db
      .update(questions)
      .set(patch)
      .where(and(eq(questions.tenantId, tenantId), eq(questions.id, id)))
      .returning();
    return rows[0] ? toQuestion(rows[0]) : null;
  }

  async delete(tenantId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(questions)
      .where(and(eq(questions.tenantId, tenantId), eq(questions.id, id)))
      .returning({ id: questions.id });
    return rows.length > 0;
  }
}
