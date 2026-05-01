import { getContext } from '@keystone-6/core/context';
import keystoneConfig from './keystone';
import * as PrismaModule from '@prisma/client';

async function main() {
  const context = getContext(keystoneConfig, PrismaModule);
  
  console.log('Seeding data...');
  
  // 1 Tenant
  const tenant = await context.sudo().query.Tenant.createOne({
    data: { name: 'Acme Corp' },
    query: 'id',
  });

  // 5 Users
  const users = await Promise.all([
    context.sudo().query.User.createOne({ data: { name: 'Alice Admin', email: 'alice@acme.com', password: 'password', role: 'ADMIN', tenant: { connect: { id: tenant.id } } }, query: 'id' }),
    context.sudo().query.User.createOne({ data: { name: 'Bob Manager', email: 'bob@acme.com', password: 'password', role: 'MANAGER', tenant: { connect: { id: tenant.id } } }, query: 'id' }),
    context.sudo().query.User.createOne({ data: { name: 'Charlie Emp', email: 'charlie@acme.com', password: 'password', role: 'EMPLOYEE', tenant: { connect: { id: tenant.id } } }, query: 'id' }),
    context.sudo().query.User.createOne({ data: { name: 'Diana Emp', email: 'diana@acme.com', password: 'password', role: 'EMPLOYEE', tenant: { connect: { id: tenant.id } } }, query: 'id' }),
    context.sudo().query.User.createOne({ data: { name: 'Eve Emp', email: 'eve@acme.com', password: 'password', role: 'EMPLOYEE', tenant: { connect: { id: tenant.id } } }, query: 'id' }),
  ]);

  // 2 Competencies
  const comp1 = await context.sudo().query.Competency.createOne({ data: { name: 'Leadership', description: 'Ability to lead teams effectively', tenant: { connect: { id: tenant.id } } }, query: 'id' });
  const comp2 = await context.sudo().query.Competency.createOne({ data: { name: 'Teamwork', description: 'Collaborates well with others', tenant: { connect: { id: tenant.id } } }, query: 'id' });

  // 4 Questions
  await context.sudo().query.Question.createOne({ data: { text: 'How well does this person lead?', type: 'RATING', competency: { connect: { id: comp1.id } } }, query: 'id' });
  await context.sudo().query.Question.createOne({ data: { text: 'Describe a time they showed leadership.', type: 'OPEN', competency: { connect: { id: comp1.id } } }, query: 'id' });
  await context.sudo().query.Question.createOne({ data: { text: 'How well does this person work in a team?', type: 'RATING', competency: { connect: { id: comp2.id } } }, query: 'id' });
  await context.sudo().query.Question.createOne({ data: { text: 'Describe a time they helped the team.', type: 'OPEN', competency: { connect: { id: comp2.id } } }, query: 'id' });

  // 1 Project
  const project = await context.sudo().query.Project.createOne({ data: { name: 'Q1 Performance Review', description: 'First quarter 360 review for Acme Corp', tenant: { connect: { id: tenant.id } } }, query: 'id' });

  // 10 Assignments (Bob evaluates Charlie, Diana, Eve. Charlie evaluates Diana, Eve, Bob, etc.)
  const assignmentsData = [
    { evaluator: users[1].id, evaluatee: users[2].id }, // Bob -> Charlie
    { evaluator: users[1].id, evaluatee: users[3].id }, // Bob -> Diana
    { evaluator: users[1].id, evaluatee: users[4].id }, // Bob -> Eve
    { evaluator: users[2].id, evaluatee: users[1].id }, // Charlie -> Bob
    { evaluator: users[3].id, evaluatee: users[1].id }, // Diana -> Bob
    { evaluator: users[4].id, evaluatee: users[1].id }, // Eve -> Bob
    { evaluator: users[2].id, evaluatee: users[3].id }, // Charlie -> Diana
    { evaluator: users[3].id, evaluatee: users[2].id }, // Diana -> Charlie
    { evaluator: users[2].id, evaluatee: users[4].id }, // Charlie -> Eve
    { evaluator: users[4].id, evaluatee: users[2].id }, // Eve -> Charlie
  ];

  for (const a of assignmentsData) {
    await context.sudo().query.Assignment.createOne({
      data: {
        project: { connect: { id: project.id } },
        evaluator: { connect: { id: a.evaluator } },
        evaluatee: { connect: { id: a.evaluatee } },
        status: 'PENDING',
      },
    });
  }

  console.log('Seed data inserted successfully!');
  process.exit(0);
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
