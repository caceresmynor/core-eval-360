import { list } from '@keystone-6/core';
import { allowAll } from '@keystone-6/core/access';
import { text, relationship, password, timestamp, select, integer } from '@keystone-6/core/fields';

export const lists = {
  Tenant: list({
    access: allowAll,
    fields: {
      name: text({ validation: { isRequired: true } }),
      users: relationship({ ref: 'User.tenant', many: true }),
      projects: relationship({ ref: 'Project.tenant', many: true }),
      competencies: relationship({ ref: 'Competency.tenant', many: true }),
      createdAt: timestamp({ defaultValue: { kind: 'now' } }),
    },
  }),

  User: list({
    access: allowAll,
    fields: {
      name: text({ validation: { isRequired: true } }),
      email: text({ validation: { isRequired: true }, isIndexed: 'unique' }),
      password: password({ validation: { isRequired: true } }),
      role: select({
        options: [
          { label: 'Admin', value: 'ADMIN' },
          { label: 'Manager', value: 'MANAGER' },
          { label: 'Employee', value: 'EMPLOYEE' },
        ],
        defaultValue: 'EMPLOYEE',
        validation: { isRequired: true },
      }),
      tenant: relationship({ ref: 'Tenant.users' }),
      assignmentsAsEvaluator: relationship({ ref: 'Assignment.evaluator', many: true }),
      assignmentsAsEvaluatee: relationship({ ref: 'Assignment.evaluatee', many: true }),
      answers: relationship({ ref: 'Answer.evaluator', many: true }),
      createdAt: timestamp({ defaultValue: { kind: 'now' } }),
    },
  }),

  Competency: list({
    access: allowAll,
    fields: {
      name: text({ validation: { isRequired: true } }),
      description: text(),
      tenant: relationship({ ref: 'Tenant.competencies' }),
      questions: relationship({ ref: 'Question.competency', many: true }),
      createdAt: timestamp({ defaultValue: { kind: 'now' } }),
    },
  }),

  Question: list({
    access: allowAll,
    fields: {
      text: text({ validation: { isRequired: true } }),
      type: select({
        options: [
          { label: 'Rating (1-5)', value: 'RATING' },
          { label: 'Open Text', value: 'OPEN' },
        ],
        defaultValue: 'RATING',
        validation: { isRequired: true },
      }),
      competency: relationship({ ref: 'Competency.questions' }),
      answers: relationship({ ref: 'Answer.question', many: true }),
      createdAt: timestamp({ defaultValue: { kind: 'now' } }),
    },
  }),

  Project: list({
    access: allowAll,
    fields: {
      name: text({ validation: { isRequired: true } }),
      description: text(),
      tenant: relationship({ ref: 'Tenant.projects' }),
      assignments: relationship({ ref: 'Assignment.project', many: true }),
      createdAt: timestamp({ defaultValue: { kind: 'now' } }),
    },
  }),

  Assignment: list({
    access: allowAll,
    fields: {
      project: relationship({ ref: 'Project.assignments' }),
      evaluator: relationship({ ref: 'User.assignmentsAsEvaluator' }),
      evaluatee: relationship({ ref: 'User.assignmentsAsEvaluatee' }),
      status: select({
        options: [
          { label: 'Pending', value: 'PENDING' },
          { label: 'In Progress', value: 'IN_PROGRESS' },
          { label: 'Completed', value: 'COMPLETED' },
        ],
        defaultValue: 'PENDING',
        validation: { isRequired: true },
      }),
      answers: relationship({ ref: 'Answer.assignment', many: true }),
      createdAt: timestamp({ defaultValue: { kind: 'now' } }),
    },
  }),

  Answer: list({
    access: allowAll,
    fields: {
      assignment: relationship({ ref: 'Assignment.answers' }),
      question: relationship({ ref: 'Question.answers' }),
      evaluator: relationship({ ref: 'User.answers' }),
      ratingValue: integer(), // For 1-5 rating
      textValue: text(),      // For open text
      createdAt: timestamp({ defaultValue: { kind: 'now' } }),
    },
  }),
};
