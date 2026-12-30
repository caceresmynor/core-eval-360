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
  readonly key: 'admin' | 'manager' | 'emp1' | 'emp2' | 'emp3' | 'wa_op';
  readonly email: string;
  readonly name: string;
  readonly phone: string | null;
  readonly role: UserRole;
  readonly isSuperadmin?: boolean;
  readonly whatsappOnly?: boolean;
  readonly department: string;
  readonly position: string;
  readonly employeeCode: string;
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

export const DEMO_CLIENT_TENANT = {
  name: 'Industrias Pacífico S.A.',
  slug: 'demo-pacifico',
  brandingJson: JSON.stringify({
    organizationName: 'Industrias Pacífico S.A.',
    subtitle: 'Evaluación de Liderazgo 360°',
    badgeText: 'IP',
    themePalette: 'emerald',
  }),
} as const;

export const DEMO_BENCHMARK_GROUP = 'Liderazgo Estándar' as const;

const DEMO_USERS: readonly DemoUserSpec[] = [
  {
    key: 'admin',
    email: 'admin@demo.example',
    name: 'Ana Administración',
    phone: '+50255500001',
    role: 'ADMIN',
    isSuperadmin: true,
    department: 'Dirección General',
    position: 'Directora de Talento',
    employeeCode: 'DEMO-001',
  },
  {
    key: 'manager',
    email: 'manager@demo.example',
    name: 'Carlos Dirección',
    phone: '+50255500002',
    role: 'MANAGER',
    department: 'Dirección General',
    position: 'Gerente General',
    employeeCode: 'DEMO-002',
  },
  {
    key: 'emp1',
    email: 'employee1@demo.example',
    name: 'Elena Producto',
    phone: '+50255500003',
    role: 'EMPLOYEE',
    department: 'Producto',
    position: 'Líder de Producto',
    employeeCode: 'DEMO-003',
  },
  {
    key: 'emp2',
    email: 'employee2@demo.example',
    name: 'Diego Ingeniería',
    phone: '+50255500004',
    role: 'EMPLOYEE',
    department: 'Ingeniería',
    position: 'Ingeniero Principal',
    employeeCode: 'DEMO-004',
  },
  {
    key: 'emp3',
    email: 'employee3@demo.example',
    name: 'Sofía Operaciones',
    phone: null,
    role: 'EMPLOYEE',
    department: 'Operaciones',
    position: 'Coordinadora de Operaciones',
    employeeCode: 'DEMO-005',
  },
  {
    key: 'wa_op',
    email: 'wa.50255500009@whatsapp.local',
    name: 'Mateo Campo',
    phone: '+50255500009',
    role: 'EMPLOYEE',
    whatsappOnly: true,
    department: 'Operaciones',
    position: 'Supervisor de Planta',
    employeeCode: 'DEMO-006',
  },
];

const DEMO_PROJECT = {
  name: 'Evaluación Anual 360° 2026',
  description: 'Ciclo anual de evaluación de desempeño 360° para demostración.',
  status: 'ACTIVE',
  benchmarkGroup: DEMO_BENCHMARK_GROUP,
} as const;

// 15 assignments (9 COMPLETED + 6 PENDING) covering full 360°/270°, Johari Window & WhatsApp-only demo:
// - Carlos Dirección: 3 DIRECT_REPORT + 1 SELF completed (high self-rating on Communication -> Blind Spot)
// - Elena Producto: 1 MANAGER + 1 PEER + 1 SELF completed (modest self-rating -> Hidden Strength + 270°)
// - Diego Ingeniería: 1 MANAGER + 1 PEER completed (0 DIRECT_REPORT -> automatic 270° renormalized weights)
//   + 1 SELF pending so logging in as employee2@demo.example immediately showcases the "Autoevaluación" badge.
// - Mateo Campo (Solo-WhatsApp, sin correo): 1 PENDING evaluation for Sofía Operaciones.
const DEMO_ASSIGNMENTS: readonly DemoAssignmentSpec[] = [
  // Pending assignments so Evaluator Portal & Reminders stay active
  { evaluator: 'emp1', evaluatee: 'emp2', relationship: 'PEER' },
  { evaluator: 'manager', evaluatee: 'emp3', relationship: 'MANAGER' },
  { evaluator: 'emp2', evaluatee: 'emp3', relationship: 'PEER' },
  { evaluator: 'emp3', evaluatee: 'emp1', relationship: 'PEER' },
  { evaluator: 'emp2', evaluatee: 'emp2', relationship: 'SELF' },
  { evaluator: 'wa_op', evaluatee: 'emp3', relationship: 'DIRECT_REPORT' },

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
          isSuperadmin: spec.isSuperadmin === true,
          whatsappOnly: spec.whatsappOnly === true,
          department: spec.department,
          position: spec.position,
          employeeCode: spec.employeeCode,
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

    // 5. Project (1) with default 1-7 Frequency scale labels & benchmarkGroup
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
        benchmarkGroup: DEMO_PROJECT.benchmarkGroup,
        now,
      });
      projectsCreated += 1;
    }

    // 6. Assignments (15: 9 COMPLETED with rich demo answers + 6 PENDING including Solo-WhatsApp)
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

    // 7. Second demo client tenant ("Industrias Pacífico S.A.") for Consultancy switcher & Historical Benchmark (P25-P75)
    await this.seedHistoricalClientDemo(now);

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
   * Seeds a secondary demo client ("Industrias Pacífico S.A.", palette "emerald")
   * with a closed historical project ("Liderazgo 2025") sharing `benchmarkGroup = "Liderazgo Estándar"`
   * and 4 completed evaluatees so both the Consultancy Switcher and Historical Favorability Zone (P25–P75)
   * work immediately out-of-the-box.
   */
  private async seedHistoricalClientDemo(now: number): Promise<void> {
    let clientTenant = await this.deps.tenants.findBySlug(DEMO_CLIENT_TENANT.slug);
    clientTenant ??= await this.deps.tenants.create({
      id: this.deps.idGenerator.newId(),
      name: DEMO_CLIENT_TENANT.name,
      slug: DEMO_CLIENT_TENANT.slug,
      brandingJson: DEMO_CLIENT_TENANT.brandingJson,
      now,
    });
    const clientTenantId = clientTenant.id;

    let histProject = await this.deps.projects.findByName(clientTenantId, 'Liderazgo 2025');
    histProject ??= await this.deps.projects.create({
      id: this.deps.idGenerator.newId(),
      tenantId: clientTenantId,
      name: 'Liderazgo 2025',
      description: 'Ciclo histórico cerrado de competencias de liderazgo (base para benchmark P25–P75).',
      status: 'CLOSED',
      scaleLabelsJson: serializeProjectScaleLabels(FREQUENCY_SCALE_LABELS_7),
      benchmarkGroup: DEMO_BENCHMARK_GROUP,
      now,
    });

    const compIds = new Map<StandardCompetencyKey, string>();
    for (const spec of STANDARD_COMPETENCIES) {
      const existing = await this.deps.competencies.findByName(clientTenantId, spec.name, histProject.id);
      if (existing) {
        compIds.set(spec.key, existing.id);
      } else {
        const created = await this.deps.competencies.create({
          id: this.deps.idGenerator.newId(),
          tenantId: clientTenantId,
          projectId: histProject.id,
          name: spec.name,
          description: spec.description,
          displayOrder: spec.displayOrder,
          now,
        });
        compIds.set(spec.key, created.id);
      }
    }

    const behIds = new Map<string, string>();
    for (const spec of STANDARD_BEHAVIORS) {
      const competencyId = compIds.get(spec.competencyKey);
      if (!competencyId) continue;
      const existing = await this.deps.behaviors.findByName(clientTenantId, competencyId, spec.name);
      if (existing) {
        behIds.set(spec.key, existing.id);
      } else {
        const created = await this.deps.behaviors.create({
          id: this.deps.idGenerator.newId(),
          tenantId: clientTenantId,
          competencyId,
          name: spec.name,
          description: spec.description,
          sortOrder: spec.sortOrder,
          now,
        });
        behIds.set(spec.key, created.id);
      }
    }

    const qIds = new Map<string, string>();
    for (const spec of STANDARD_QUESTIONS) {
      const competencyId = compIds.get(spec.competencyKey);
      if (!competencyId) continue;
      const behaviorId = spec.behaviorKey ? (behIds.get(spec.behaviorKey) ?? null) : null;
      const existing = await this.deps.questions.findByPrompt(clientTenantId, competencyId, spec.prompt);
      if (existing) {
        qIds.set(spec.key, existing.id);
      } else {
        const created = await this.deps.questions.create({
          id: this.deps.idGenerator.newId(),
          tenantId: clientTenantId,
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
        qIds.set(spec.key, created.id);
      }
    }

    const ensureClientUser = async (spec: {
      email: string;
      name: string;
      role: UserRole;
      department: string;
      position: string;
    }) => {
      const existing = await this.deps.users.findByEmail(clientTenantId, spec.email);
      if (existing) return existing;
      return this.deps.users.create({
        id: this.deps.idGenerator.newId(),
        tenantId: clientTenantId,
        email: spec.email,
        name: spec.name,
        role: spec.role,
        department: spec.department,
        position: spec.position,
        now,
      });
    };

    const director = await ensureClientUser({
      email: 'direccion@pacifico.example',
      name: 'Roberto Pacífico',
      role: 'MANAGER',
      department: 'Dirección General',
      position: 'Director Ejecutivo',
    });

    const historicalEvaluatees: readonly {
      email: string;
      name: string;
      department: string;
      position: string;
      ratings: Readonly<Record<string, number>>;
    }[] = [
      {
        email: 'lider1@pacifico.example',
        name: 'Laura Logística',
        department: 'Operaciones',
        position: 'Gerente de Logística',
        ratings: {
          q_lead_1: 5,
          q_lead_2: 5,
          q_comm_1: 5,
          q_comm_2: 5,
          q_res_1: 6,
          q_res_2: 5,
          q_str_1: 5,
          q_str_2: 5,
          q_adap_1: 5,
          q_adap_2: 5,
        },
      },
      {
        email: 'lider2@pacifico.example',
        name: 'Andrés Comercial',
        department: 'Comercial',
        position: 'Jefe Comercial',
        ratings: {
          q_lead_1: 6,
          q_lead_2: 6,
          q_comm_1: 6,
          q_comm_2: 5,
          q_res_1: 6,
          q_res_2: 6,
          q_str_1: 6,
          q_str_2: 5,
          q_adap_1: 6,
          q_adap_2: 5,
        },
      },
      {
        email: 'lider3@pacifico.example',
        name: 'Valeria Finanzas',
        department: 'Finanzas',
        position: 'Contralora',
        ratings: {
          q_lead_1: 5,
          q_lead_2: 4,
          q_comm_1: 4,
          q_comm_2: 5,
          q_res_1: 5,
          q_res_2: 5,
          q_str_1: 5,
          q_str_2: 4,
          q_adap_1: 4,
          q_adap_2: 5,
        },
      },
      {
        email: 'lider4@pacifico.example',
        name: 'Javier Planta',
        department: 'Operaciones',
        position: 'Superintendente de Planta',
        ratings: {
          q_lead_1: 6,
          q_lead_2: 5,
          q_comm_1: 5,
          q_comm_2: 6,
          q_res_1: 6,
          q_res_2: 5,
          q_str_1: 6,
          q_str_2: 6,
          q_adap_1: 6,
          q_adap_2: 6,
        },
      },
    ];

    for (const ev of historicalEvaluatees) {
      const user = await ensureClientUser({
        email: ev.email,
        name: ev.name,
        role: 'EMPLOYEE',
        department: ev.department,
        position: ev.position,
      });

      const existingAsgn = await this.deps.assignments.findByNaturalKey(
        clientTenantId,
        histProject.id,
        director.id,
        user.id,
      );
      if (existingAsgn) continue;

      const createdAsgn = await this.deps.assignments.create({
        id: this.deps.idGenerator.newId(),
        tenantId: clientTenantId,
        projectId: histProject.id,
        evaluatorId: director.id,
        evaluateeId: user.id,
        relationship: 'MANAGER',
        status: 'PENDING',
        now,
      });

      for (const qSpec of STANDARD_QUESTIONS) {
        if (qSpec.type !== 'RATING') continue;
        const questionId = qIds.get(qSpec.key);
        const ratingValue = Reflect.get(ev.ratings, qSpec.key) as number | undefined;
        if (!questionId || ratingValue === undefined) continue;
        await this.deps.answers.upsert({
          id: this.deps.idGenerator.newId(),
          tenantId: clientTenantId,
          assignmentId: createdAsgn.id,
          questionId,
          ratingValue,
          textValue: null,
          now,
        });
      }
      await this.deps.assignments.markCompleted(clientTenantId, createdAsgn.id, now);
    }
  }

  /**
   * Purges all data belonging to the demo tenants (`demo-org` and `demo-pacifico`) so the
   * initial empty-database onboarding flow can be demonstrated again cleanly.
   */
  async resetDemoData(): Promise<ResetDemoSummary> {
    await this.deps.tenants.deleteBySlugCascade(DEMO_CLIENT_TENANT.slug);
    await this.deps.tenants.deleteBySlugCascade(DEMO_TENANT.slug);
    return {
      success: true,
      reset: true,
      tenantSlug: DEMO_TENANT.slug,
    };
  }
}
