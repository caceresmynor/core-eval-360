import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createTestSqliteDb, type TestSqliteDb } from './sqlite-d1';

const NOW = Date.UTC(2026, 0, 15, 12, 0, 0);

describe('SQLite / D1 schema constraints (migrations/0001_initial.sql)', () => {
  let db: TestSqliteDb;

  beforeEach(() => {
    db = createTestSqliteDb({ migrate: true });
    db.sqlite
      .prepare('INSERT INTO tenants (id, name, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run('t1', 'Tenant Uno', 'tenant-1', NOW, NOW);
    db.sqlite
      .prepare(
        'INSERT INTO users (id, tenant_id, email, name, role, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)',
      )
      .run('u1', 't1', 'u1@example.com', 'User 1', 'MANAGER', NOW, NOW);
    db.sqlite
      .prepare(
        'INSERT INTO users (id, tenant_id, email, name, role, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)',
      )
      .run('u2', 't1', 'u2@example.com', 'User 2', 'EMPLOYEE', NOW, NOW);
    db.sqlite
      .prepare(
        'INSERT INTO projects (id, tenant_id, name, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run('p1', 't1', 'Proyecto 2026', 'ACTIVE', NOW, NOW);
  });

  afterEach(() => {
    db.close();
  });

  it('rejects duplicate (evaluator_id, evaluatee_id, project_id) assignments', () => {
    const insert = db.sqlite.prepare(
      'INSERT INTO assignments (id, tenant_id, project_id, evaluator_id, evaluatee_id, relationship, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    insert.run('a1', 't1', 'p1', 'u1', 'u2', 'MANAGER', 'PENDING', NOW, NOW);

    expect(() => {
      insert.run('a2', 't1', 'p1', 'u1', 'u2', 'PEER', 'PENDING', NOW, NOW);
    }).toThrow(/UNIQUE/i);
  });

  it('rejects self-assignment (evaluator_id === evaluatee_id)', () => {
    const insert = db.sqlite.prepare(
      'INSERT INTO assignments (id, tenant_id, project_id, evaluator_id, evaluatee_id, relationship, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );

    expect(() => {
      insert.run('a-self', 't1', 'p1', 'u1', 'u1', 'PEER', 'PENDING', NOW, NOW);
    }).toThrow(/CHECK/i);
  });

  it('rejects invalid user role and uppercase email', () => {
    const insertUser = db.sqlite.prepare(
      'INSERT INTO users (id, tenant_id, email, name, role, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)',
    );

    expect(() => {
      insertUser.run('u-bad-role', 't1', 'bad@example.com', 'Bad Role', 'SUPERADMIN', NOW, NOW);
    }).toThrow(/CHECK/i);

    expect(() => {
      insertUser.run('u-upper', 't1', 'UPPER@example.com', 'Upper Email', 'EMPLOYEE', NOW, NOW);
    }).toThrow(/CHECK/i);
  });

  it('rejects invalid assignment status, relationship and project status', () => {
    const insertAssignment = db.sqlite.prepare(
      'INSERT INTO assignments (id, tenant_id, project_id, evaluator_id, evaluatee_id, relationship, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );

    expect(() => {
      insertAssignment.run('a-bad-status', 't1', 'p1', 'u1', 'u2', 'PEER', 'ARCHIVED', NOW, NOW);
    }).toThrow(/CHECK/i);

    expect(() => {
      insertAssignment.run('a-bad-rel', 't1', 'p1', 'u1', 'u2', 'BOSS', 'PENDING', NOW, NOW);
    }).toThrow(/CHECK/i);

    const insertProject = db.sqlite.prepare(
      'INSERT INTO projects (id, tenant_id, name, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    );
    expect(() => {
      insertProject.run('p-bad', 't1', 'Bad Project', 'INVALID', NOW, NOW);
    }).toThrow(/CHECK/i);
  });

  it('enforces UNIQUE(assignment_id, question_id) and rating range 1..7 on answers', () => {
    db.sqlite
      .prepare(
        'INSERT INTO competencies (id, tenant_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run('c1', 't1', 'Liderazgo', NOW, NOW);
    db.sqlite
      .prepare(
        'INSERT INTO questions (id, tenant_id, competency_id, prompt, type, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run('q1', 't1', 'c1', 'Pregunta 1', 'RATING', NOW, NOW);
    db.sqlite
      .prepare(
        'INSERT INTO assignments (id, tenant_id, project_id, evaluator_id, evaluatee_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run('a1', 't1', 'p1', 'u1', 'u2', NOW, NOW);

    const insertAnswer = db.sqlite.prepare(
      'INSERT INTO answers (id, tenant_id, assignment_id, question_id, rating_value, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );

    expect(() => {
      insertAnswer.run('ans-bad', 't1', 'a1', 'q1', 9, NOW, NOW);
    }).toThrow(/CHECK/i);

    insertAnswer.run('ans1', 't1', 'a1', 'q1', 6, NOW, NOW);
    expect(() => {
      insertAnswer.run('ans2', 't1', 'a1', 'q1', 5, NOW, NOW);
    }).toThrow(/UNIQUE/i);
  });
});
