import { FREQUENCY_SCALE_LABELS_7, serializeProjectScaleLabels } from '../../shared/scale-labels';
import type { AssignmentRelationship, UserRole } from '../../shared/types';
import type { IClock } from '../ports/clock';
import type { IIdGenerator } from '../ports/id-generator';
import type {
  IAnswerRepository,
  IAssignmentRepository,
  IBehaviorRepository,
  ICompetencyRepository,
  IProjectRepository,
  IQuestionRepository,
  ITenantRepository,
  IUserRepository,
} from '../ports/repositories';
import {
  STANDARD_BEHAVIORS,
  STANDARD_COMPETENCIES,
  STANDARD_QUESTIONS,
  type StandardCompetencyKey,
} from './standard-template';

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
  readonly behaviors: EntitySeedCount;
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
  readonly behaviors: IBehaviorRepository;
  readonly questions: IQuestionRepository;
  readonly projects: IProjectRepository;
  readonly assignments: IAssignmentRepository;
  readonly answers: IAnswerRepository;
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

interface DemoCompletedSeedPayload {
  /** Rating values indexed by StandardQuestionSpec.key for all 10 RATING questions. */
  readonly ratings: Readonly<Record<string, number>>;
  /** Constructive Spanish comments indexed by StandardQuestionSpec.key for the 2 OPEN questions. */
  readonly openAnswers: Readonly<Record<string, string>>;
}

interface DemoAssignmentSpec {
  readonly evaluator: DemoUserSpec['key'];
  readonly evaluatee: DemoUserSpec['key'];
  readonly relationship: AssignmentRelationship;
  /** When present, seeds the assignment as COMPLETED with realistic answers for executive reports. */
  readonly completedSeed?: DemoCompletedSeedPayload;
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

const DEMO_PROJECT = {
  name: 'Evaluación Anual 360° 2026',
  description: 'Ciclo anual de evaluación de desempeño 360° para demostración.',
  status: 'ACTIVE',
} as const;

// 14 assignments (9 COMPLETED + 5 PENDING) covering full 360°/270° + Johari Window demo:
// - Carlos Dirección: 3 DIRECT_REPORT + 1 SELF completed (high self-rating on Communication -> Blind Spot)
// - Elena Producto: 1 MANAGER + 1 PEER + 1 SELF completed (modest self-rating -> Hidden Strength + 270°)
// - Diego Ingeniería: 1 MANAGER + 1 PEER completed (0 DIRECT_REPORT -> automatic 270° renormalized weights)
//   + 1 SELF pending so logging in as employee2@demo.example immediately showcases the "Autoevaluación" badge.
const DEMO_ASSIGNMENTS: readonly DemoAssignmentSpec[] = [
  // Pending assignments so Evaluator Portal & Reminders stay active
  { evaluator: 'emp1', evaluatee: 'emp2', relationship: 'PEER' },
  { evaluator: 'manager', evaluatee: 'emp3', relationship: 'MANAGER' },
  { evaluator: 'emp2', evaluatee: 'emp3', relationship: 'PEER' },
  { evaluator: 'emp3', evaluatee: 'emp1', relationship: 'PEER' },
  { evaluator: 'emp2', evaluatee: 'emp2', relationship: 'SELF' },

  // 3 COMPLETED DIRECT_REPORT evaluations for Carlos Dirección (satisfies strict k=3 anonymity).
  {
    evaluator: 'emp1',
    evaluatee: 'manager',
    relationship: 'DIRECT_REPORT',
    completedSeed: {
      ratings: {
        q_lead_1: 6,
        q_lead_2: 5,
        q_comm_1: 4,
        q_comm_2: 5,
        q_res_1: 6,
        q_res_2: 7,
        q_str_1: 7,
        q_str_2: 6,
        q_adap_1: 5,
        q_adap_2: 6,
      },
      openAnswers: {
        q_open_1:
          'Aporta una visión estratégica muy clara en los momentos de planificación trimestral y respalda al equipo.',
        q_open_2:
          'Dedicar más espacio a sesiones 1:1 de retroalimentación continua ayudaría a alinear prioridades con mayor anticipación.',
      },
    },
  },
  {
    evaluator: 'emp2',
    evaluatee: 'manager',
    relationship: 'DIRECT_REPORT',
    completedSeed: {
      ratings: {
        q_lead_1: 6,
        q_lead_2: 6,
        q_comm_1: 4,
        q_comm_2: 4,
        q_res_1: 7,
        q_res_2: 6,
        q_str_1: 6,
        q_str_2: 7,
        q_adap_1: 6,
        q_adap_2: 5,
      },
      openAnswers: {
        q_open_1:
          'Mantiene el foco en objetivos de negocio y ayuda a destrabar dependencias técnicas entre equipos.',
        q_open_2:
          'Documentar los acuerdos clave después de reuniones ejecutivas evitaría malentendidos en los entregables.',
      },
    },
  },
  {
    evaluator: 'emp3',
    evaluatee: 'manager',
    relationship: 'DIRECT_REPORT',
    completedSeed: {
      ratings: {
        q_lead_1: 5,
        q_lead_2: 6,
        q_comm_1: 5,
        q_comm_2: 4,
        q_res_1: 6,
        q_res_2: 6,
        q_str_1: 7,
        q_str_2: 6,
        q_adap_1: 6,
        q_adap_2: 6,
      },
      openAnswers: {
        q_open_1: 'Inspira confianza y toma decisiones basadas en datos incluso bajo presión operativa.',
        q_open_2:
          'Comunicar con mayor antelación los cambios de prioridad para facilitar la coordinación operativa.',
      },
    },
  },

  // COMPLETED SELF evaluation for Carlos Dirección -> triggers Johari BLIND_SPOT in Comunicación Efectiva (6.50 vs 4.33).
  {
    evaluator: 'manager',
    evaluatee: 'manager',
    relationship: 'SELF',
    completedSeed: {
      ratings: {
        q_lead_1: 6,
        q_lead_2: 6,
        q_comm_1: 7,
        q_comm_2: 6,
        q_res_1: 6,
        q_res_2: 7,
        q_str_1: 7,
        q_str_2: 6,
        q_adap_1: 6,
        q_adap_2: 6,
      },
      openAnswers: {
        q_open_1:
          'Considero que transmito dirección estratégica clara y mantengo una comunicación abierta con el equipo.',
        q_open_2: 'Seguir ampliando la delegación en iniciativas interfuncionales de largo plazo.',
      },
    },
  },

  // 2 COMPLETED evaluations for Elena Producto (1 MANAGER + 1 PEER -> 270° with perspective contrast).
  {
    evaluator: 'manager',
    evaluatee: 'emp1',
    relationship: 'MANAGER',
    completedSeed: {
      ratings: {
        q_lead_1: 7,
        q_lead_2: 6,
        q_comm_1: 7,
        q_comm_2: 6,
        q_res_1: 6,
        q_res_2: 7,
        q_str_1: 5,
        q_str_2: 5,
        q_adap_1: 6,
        q_adap_2: 7,
      },
      openAnswers: {
        q_open_1:
          'Excelente capacidad de articulación entre producto y negocio; siempre comunica riesgos con transparencia.',
        q_open_2:
          'Profundizar en métricas financieras de largo plazo fortalecerá aún más sus propuestas de roadmap.',
      },
    },
  },
  {
    evaluator: 'emp2',
    evaluatee: 'emp1',
    relationship: 'PEER',
    completedSeed: {
      ratings: {
        q_lead_1: 5,
        q_lead_2: 5,
        q_comm_1: 6,
        q_comm_2: 6,
        q_res_1: 6,
        q_res_2: 6,
        q_str_1: 7,
        q_str_2: 6,
        q_adap_1: 6,
        q_adap_2: 6,
      },
      openAnswers: {
        q_open_1:
          'Traduce necesidades complejas en especificaciones claras y escucha activamente las propuestas técnicas.',
        q_open_2:
          'Involucrar a ingeniería en fases aún más tempranas de descubrimiento acelerará la validación de soluciones.',
      },
    },
  },

  // COMPLETED SELF evaluation for Elena Producto -> triggers Johari HIDDEN_STRENGTH (modest self-rating vs strong 360°).
  {
    evaluator: 'emp1',
    evaluatee: 'emp1',
    relationship: 'SELF',
    completedSeed: {
      ratings: {
        q_lead_1: 5,
        q_lead_2: 5,
        q_comm_1: 5,
        q_comm_2: 4,
        q_res_1: 5,
        q_res_2: 5,
        q_str_1: 5,
        q_str_2: 5,
        q_adap_1: 4,
        q_adap_2: 5,
      },
      openAnswers: {
        q_open_1: 'Busco mantener orden en el backlog y coordinar adecuadamente con ingeniería.',
        q_open_2: 'Siento que aún puedo mejorar la claridad de mis presentaciones ejecutivas.',
      },
    },
  },

  // 2 COMPLETED evaluations for Diego Ingeniería (1 MANAGER + 1 PEER, 0 DIRECT_REPORT -> automatic 270° renormalization).
  {
    evaluator: 'manager',
    evaluatee: 'emp2',
    relationship: 'MANAGER',
    completedSeed: {
      ratings: {
        q_lead_1: 5,
        q_lead_2: 4,
        q_comm_1: 4,
        q_comm_2: 3,
        q_res_1: 7,
        q_res_2: 7,
        q_str_1: 6,
        q_str_2: 7,
        q_adap_1: 5,
        q_adap_2: 5,
      },
      openAnswers: {
        q_open_1:
          'Referente técnico con ejecución impecable y gran rigor analítico en arquitectura y seguridad.',
        q_open_2:
          'Practicar presentaciones ejecutivas más sintéticas facilitará compartir sus logros con audiencias no técnicas.',
      },
    },
  },
  {
    evaluator: 'emp3',
    evaluatee: 'emp2',
    relationship: 'PEER',
    completedSeed: {
      ratings: {
        q_lead_1: 5,
        q_lead_2: 5,
        q_comm_1: 5,
        q_comm_2: 5,
        q_res_1: 6,
        q_res_2: 7,
        q_str_1: 6,
        q_str_2: 6,
        q_adap_1: 6,
        q_adap_2: 6,
      },
      openAnswers: {
        q_open_1:
          'Siempre está dispuesto a apoyar a operaciones para resolver incidentes complejos con calma.',
        q_open_2:
          'Compartir resúmenes breves tras cada despliegue ayudaría a que todo el equipo siga el ritmo de cambios.',
      },
    },
  },
];

/**
 * Pure, idempotent demo seed service (DB-02, REP-01).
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

    // 3. Competencies (5)
    const competencyIds = new Map<StandardCompetencyKey, string>();
    let competenciesCreated = 0;
    let competenciesExisting = 0;
    for (const spec of STANDARD_COMPETENCIES) {
      const existing = await this.deps.competencies.findByName(tenantId, spec.name, null);
      if (existing) {
        competencyIds.set(spec.key, existing.id);
        competenciesExisting += 1;
      } else {
        const created = await this.deps.competencies.create({
          id: this.deps.idGenerator.newId(),
          tenantId,
          projectId: null,
          name: spec.name,
          description: spec.description,
          displayOrder: spec.displayOrder,
          now,
        });
        competencyIds.set(spec.key, created.id);
        competenciesCreated += 1;
      }
    }

    // 3b. Behaviors (10 observable behaviors — 2 per competency)
    const behaviorIds = new Map<string, string>();
    let behaviorsCreated = 0;
    let behaviorsExisting = 0;
    for (const spec of STANDARD_BEHAVIORS) {
      const competencyId = competencyIds.get(spec.competencyKey);
      if (!competencyId) throw new Error(`Missing competency for behavior ${spec.key}`);
      const existing = await this.deps.behaviors.findByName(tenantId, competencyId, spec.name);
      if (existing) {
        behaviorIds.set(spec.key, existing.id);
        behaviorsExisting += 1;
      } else {
        const created = await this.deps.behaviors.create({
          id: this.deps.idGenerator.newId(),
          tenantId,
          competencyId,
          name: spec.name,
          description: spec.description,
          sortOrder: spec.sortOrder,
          now,
        });
        behaviorIds.set(spec.key, created.id);
        behaviorsCreated += 1;
      }
    }

    // 4. Questions (12: 10 RATING linked to behaviors with targetScore=6 + 2 OPEN)
    const questionIds = new Map<string, string>();
    let questionsCreated = 0;
    let questionsExisting = 0;
    for (const spec of STANDARD_QUESTIONS) {
      const competencyId = competencyIds.get(spec.competencyKey);
      if (!competencyId) throw new Error(`Missing competency for key ${spec.competencyKey}`);
      const behaviorId = spec.behaviorKey ? (behaviorIds.get(spec.behaviorKey) ?? null) : null;
      const existing = await this.deps.questions.findByPrompt(tenantId, competencyId, spec.prompt);
      if (existing) {
        questionIds.set(spec.key, existing.id);
        questionsExisting += 1;
      } else {
        const created = await this.deps.questions.create({
          id: this.deps.idGenerator.newId(),
          tenantId,
          competencyId,
          behaviorId,
          prompt: spec.prompt,
          type: spec.type,
          scaleMin: spec.scaleMin,
          scaleMax: spec.scaleMax,
          targetScore: spec.targetScore,
          isRequired: spec.isRequired,
          displayOrder: spec.displayOrder,
          now,
        });
        questionIds.set(spec.key, created.id);
        questionsCreated += 1;
      }
    }

    // 5. Project (1) with default 1-7 Frequency scale labels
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
        scaleLabelsJson: serializeProjectScaleLabels(FREQUENCY_SCALE_LABELS_7),
        now,
      });
      projectsCreated += 1;
    }

    // 6. Assignments (14: 9 COMPLETED with rich demo answers + 5 PENDING)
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
        const createdAssignment = await this.deps.assignments.create({
          id: this.deps.idGenerator.newId(),
          tenantId,
          projectId: project.id,
          evaluatorId,
          evaluateeId,
          relationship: spec.relationship,
          status: 'PENDING',
          now,
        });

        if (spec.completedSeed) {
          for (const qSpec of STANDARD_QUESTIONS) {
            const questionId = questionIds.get(qSpec.key);
            if (!questionId) continue;
            if (qSpec.type === 'RATING') {
              const ratingValue = Reflect.get(spec.completedSeed.ratings, qSpec.key) as number | undefined;
              if (ratingValue !== undefined) {
                await this.deps.answers.upsert({
                  id: this.deps.idGenerator.newId(),
                  tenantId,
                  assignmentId: createdAssignment.id,
                  questionId,
                  ratingValue,
                  textValue: null,
                  now,
                });
              }
            } else {
              const textValue = Reflect.get(spec.completedSeed.openAnswers, qSpec.key) as string | undefined;
              if (textValue !== undefined) {
                await this.deps.answers.upsert({
                  id: this.deps.idGenerator.newId(),
                  tenantId,
                  assignmentId: createdAssignment.id,
                  questionId,
                  ratingValue: null,
                  textValue,
                  now,
                });
              }
            }
          }
          await this.deps.assignments.markCompleted(tenantId, createdAssignment.id, now);
        }

        assignmentsCreated += 1;
      }
    }

    return {
      tenantSlug: tenant.slug,
      tenantId,
      tenants: { created: tenantsCreated, existing: tenantsExisting },
      users: { created: usersCreated, existing: usersExisting },
      competencies: { created: competenciesCreated, existing: competenciesExisting },
      behaviors: { created: behaviorsCreated, existing: behaviorsExisting },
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
