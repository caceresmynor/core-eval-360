import type { AssignmentRelationship, QuestionType, UserRole } from '../../shared/types';
import type { IClock } from '../ports/clock';
import type { IIdGenerator } from '../ports/id-generator';
import type {
  IAssignmentRepository,
  ICompetencyRepository,
  IProjectRepository,
  IQuestionRepository,
  ITenantRepository,
  IUserRepository,
} from '../ports/repositories';

export interface EntitySeedCount {
  readonly created: number;
  readonly existing: number;
}

export interface SeedSummary {
  readonly tenantSlug: string;
  readonly tenantId: string;
  readonly tenants: EntitySeedCount;
  readonly users: EntitySeedCount;
  readonly competencies: EntitySeedCount;
  readonly questions: EntitySeedCount;
  readonly projects: EntitySeedCount;
  readonly assignments: EntitySeedCount;
}

export interface ResetDemoSummary {
  readonly success: true;
  readonly reset: true;
  readonly tenantSlug: string;
}

export interface SeedServiceDeps {
  readonly tenants: ITenantRepository;
  readonly users: IUserRepository;
  readonly competencies: ICompetencyRepository;
  readonly questions: IQuestionRepository;
  readonly projects: IProjectRepository;
  readonly assignments: IAssignmentRepository;
  readonly clock: IClock;
  readonly idGenerator: IIdGenerator;
}

interface DemoUserSpec {
  readonly key: 'admin' | 'manager' | 'emp1' | 'emp2' | 'emp3';
  readonly email: string;
  readonly name: string;
  readonly phone: string | null;
  readonly role: UserRole;
}

interface DemoCompetencySpec {
  readonly key: 'leadership' | 'communication';
  readonly name: string;
  readonly description: string;
  readonly displayOrder: number;
}

interface DemoQuestionSpec {
  readonly competencyKey: DemoCompetencySpec['key'];
  readonly prompt: string;
  readonly type: QuestionType;
  readonly displayOrder: number;
}

interface DemoAssignmentSpec {
  readonly evaluator: DemoUserSpec['key'];
  readonly evaluatee: DemoUserSpec['key'];
  readonly relationship: AssignmentRelationship;
}

export const DEMO_TENANT = {
  name: 'Organización Demo 360',
  slug: 'demo-org',
} as const;

const DEMO_USERS: readonly DemoUserSpec[] = [
  {
    key: 'admin',
    email: 'admin@demo.example',
    name: 'Ana Administración',
    phone: '+50255500001',
    role: 'ADMIN',
  },
  {
    key: 'manager',
    email: 'manager@demo.example',
    name: 'Carlos Dirección',
    phone: '+50255500002',
    role: 'MANAGER',
  },
  {
    key: 'emp1',
    email: 'employee1@demo.example',
    name: 'Elena Producto',
    phone: '+50255500003',
    role: 'EMPLOYEE',
  },
  {
    key: 'emp2',
    email: 'employee2@demo.example',
    name: 'Diego Ingeniería',
    phone: '+50255500004',
    role: 'EMPLOYEE',
  },
  {
    key: 'emp3',
    email: 'employee3@demo.example',
    name: 'Sofía Operaciones',
    phone: null,
    role: 'EMPLOYEE',
  },
];

const DEMO_COMPETENCIES: readonly DemoCompetencySpec[] = [
  {
    key: 'leadership',
    name: 'Liderazgo Colaborativo',
    description: 'Fomenta la colaboración, el desarrollo del equipo y el logro de metas compartidas.',
    displayOrder: 1,
  },
  {
    key: 'communication',
    name: 'Comunicación Efectiva',
    description:
      'Transmite ideas con claridad, practica escucha activa y entrega retroalimentación constructiva.',
    displayOrder: 2,
  },
];

const DEMO_QUESTIONS: readonly DemoQuestionSpec[] = [
  {
    competencyKey: 'leadership',
    prompt: 'Promueve la colaboración entre áreas y apoya al equipo para superar obstáculos.',
    type: 'RATING',
    displayOrder: 1,
  },
  {
    competencyKey: 'leadership',
    prompt: 'Delega responsabilidades con claridad y reconoce los logros de sus colegas.',
    type: 'RATING',
    displayOrder: 2,
  },
  {
    competencyKey: 'communication',
    prompt: 'Comunica expectativas, avances y riesgos de forma clara y oportuna.',
    type: 'RATING',
    displayOrder: 3,
  },
  {
    competencyKey: 'communication',
    prompt: '¿Qué fortalezas y oportunidades de mejora destacarías en su comunicación diaria?',
    type: 'OPEN',
    displayOrder: 4,
  },
];

const DEMO_PROJECT = {
  name: 'Evaluación Anual 360° 2026',
  description: 'Ciclo anual de evaluación de desempeño 360° para demostración.',
  status: 'ACTIVE',
} as const;

// 10 cross assignments: manager → 3 team, 3 team → manager, 4 peer evaluations (0 self-assignments).
const DEMO_ASSIGNMENTS: readonly DemoAssignmentSpec[] = [
  { evaluator: 'manager', evaluatee: 'emp1', relationship: 'MANAGER' },
  { evaluator: 'manager', evaluatee: 'emp2', relationship: 'MANAGER' },
  { evaluator: 'manager', evaluatee: 'emp3', relationship: 'MANAGER' },
  { evaluator: 'emp1', evaluatee: 'manager', relationship: 'DIRECT_REPORT' },
  { evaluator: 'emp2', evaluatee: 'manager', relationship: 'DIRECT_REPORT' },
  { evaluator: 'emp3', evaluatee: 'manager', relationship: 'DIRECT_REPORT' },
  { evaluator: 'emp1', evaluatee: 'emp2', relationship: 'PEER' },
  { evaluator: 'emp2', evaluatee: 'emp3', relationship: 'PEER' },
  { evaluator: 'emp3', evaluatee: 'emp1', relationship: 'PEER' },
  { evaluator: 'emp2', evaluatee: 'emp1', relationship: 'PEER' },
];

/**
 * Pure, idempotent demo seed service (DB-02).
 * Running it N times creates each entity once and reports created vs existing counts.
 */
export class SeedService {
  private readonly deps: SeedServiceDeps;

  constructor(deps: SeedServiceDeps) {
    this.deps = deps;
  }

  async run(): Promise<SeedSummary> {
    const now = this.deps.clock.now();

    // 1. Tenant
    let tenant = await this.deps.tenants.findBySlug(DEMO_TENANT.slug);
    let tenantsCreated = 0;
    let tenantsExisting = 0;
    if (tenant) {
      tenantsExisting += 1;
    } else {
      tenant = await this.deps.tenants.create({
        id: this.deps.idGenerator.newId(),
        name: DEMO_TENANT.name,
        slug: DEMO_TENANT.slug,
        now,
      });
      tenantsCreated += 1;
    }
    const tenantId = tenant.id;

    // 2. Users (5)
    const userIds = new Map<DemoUserSpec['key'], string>();
    let usersCreated = 0;
    let usersExisting = 0;
    for (const spec of DEMO_USERS) {
      const existing = await this.deps.users.findByEmail(tenantId, spec.email);
      if (existing) {
        userIds.set(spec.key, existing.id);
        usersExisting += 1;
      } else {
        const created = await this.deps.users.create({
          id: this.deps.idGenerator.newId(),
          tenantId,
          email: spec.email,
          name: spec.name,
          phone: spec.phone,
          role: spec.role,
          now,
        });
        userIds.set(spec.key, created.id);
        usersCreated += 1;
      }
    }

    // 3. Competencies (2)
    const competencyIds = new Map<DemoCompetencySpec['key'], string>();
    let competenciesCreated = 0;
    let competenciesExisting = 0;
    for (const spec of DEMO_COMPETENCIES) {
      const existing = await this.deps.competencies.findByName(tenantId, spec.name);
      if (existing) {
        competencyIds.set(spec.key, existing.id);
        competenciesExisting += 1;
      } else {
        const created = await this.deps.competencies.create({
          id: this.deps.idGenerator.newId(),
          tenantId,
          name: spec.name,
          description: spec.description,
          displayOrder: spec.displayOrder,
          now,
        });
        competencyIds.set(spec.key, created.id);
        competenciesCreated += 1;
      }
    }

    // 4. Questions (4)
    let questionsCreated = 0;
    let questionsExisting = 0;
    for (const spec of DEMO_QUESTIONS) {
      const competencyId = competencyIds.get(spec.competencyKey);
      if (!competencyId) throw new Error(`Missing competency for key ${spec.competencyKey}`);
      const existing = await this.deps.questions.findByPrompt(tenantId, competencyId, spec.prompt);
      if (existing) {
        questionsExisting += 1;
      } else {
        await this.deps.questions.create({
          id: this.deps.idGenerator.newId(),
          tenantId,
          competencyId,
          prompt: spec.prompt,
          type: spec.type,
          scaleMin: 1,
          scaleMax: 7,
          isRequired: true,
          displayOrder: spec.displayOrder,
          now,
        });
        questionsCreated += 1;
      }
    }

    // 5. Project (1)
    let project = await this.deps.projects.findByName(tenantId, DEMO_PROJECT.name);
    let projectsCreated = 0;
    let projectsExisting = 0;
    if (project) {
      projectsExisting += 1;
    } else {
      project = await this.deps.projects.create({
        id: this.deps.idGenerator.newId(),
        tenantId,
        name: DEMO_PROJECT.name,
        description: DEMO_PROJECT.description,
        status: DEMO_PROJECT.status,
        now,
      });
      projectsCreated += 1;
    }

    // 6. Assignments (10)
    let assignmentsCreated = 0;
    let assignmentsExisting = 0;
    for (const spec of DEMO_ASSIGNMENTS) {
      const evaluatorId = userIds.get(spec.evaluator);
      const evaluateeId = userIds.get(spec.evaluatee);
      if (!evaluatorId || !evaluateeId) {
        throw new Error(`Missing user for assignment ${spec.evaluator} -> ${spec.evaluatee}`);
      }
      const existing = await this.deps.assignments.findByNaturalKey(
        tenantId,
        project.id,
        evaluatorId,
        evaluateeId,
      );
      if (existing) {
        assignmentsExisting += 1;
      } else {
        await this.deps.assignments.create({
          id: this.deps.idGenerator.newId(),
          tenantId,
          projectId: project.id,
          evaluatorId,
          evaluateeId,
          relationship: spec.relationship,
          status: 'PENDING',
          now,
        });
        assignmentsCreated += 1;
      }
    }

    return {
      tenantSlug: tenant.slug,
      tenantId,
      tenants: { created: tenantsCreated, existing: tenantsExisting },
      users: { created: usersCreated, existing: usersExisting },
      competencies: { created: competenciesCreated, existing: competenciesExisting },
      questions: { created: questionsCreated, existing: questionsExisting },
      projects: { created: projectsCreated, existing: projectsExisting },
      assignments: { created: assignmentsCreated, existing: assignmentsExisting },
    };
  }

  /**
   * Purges all data belonging to the demo tenant (`slug = "demo-org"`) so the
   * initial empty-database onboarding flow can be demonstrated again.
   */
  async resetDemoData(): Promise<ResetDemoSummary> {
    await this.deps.tenants.deleteBySlugCascade(DEMO_TENANT.slug);
    return {
      success: true,
      reset: true,
      tenantSlug: DEMO_TENANT.slug,
    };
  }
}
