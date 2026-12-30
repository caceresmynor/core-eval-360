import { resolveTenantBranding, serializeTenantBranding } from '../../shared/branding';
import { resolveProjectScaleLabels } from '../../shared/scale-labels';
import type { BrandThemePalette, ProjectStatus, TenantBranding } from '../../shared/types';
import { resolveProjectWeights } from '../../shared/weights';
import { ConflictError, NotFoundError } from '../errors';
import type { IClock } from '../ports/clock';
import type { IIdGenerator } from '../ports/id-generator';
import type {
  IAssignmentRepository,
  IAuditLogRepository,
  IBehaviorRepository,
  ICompetencyRepository,
  IProjectRepository,
  IQuestionRepository,
  ISessionRepository,
  ITenantRepository,
  IUserRepository,
} from '../ports/repositories';
import type { CloneProjectResult } from './questionnaire-service';

export interface ConsultancyServiceDeps {
  readonly tenants: ITenantRepository;
  readonly users: IUserRepository;
  readonly projects: IProjectRepository;
  readonly competencies: ICompetencyRepository;
  readonly behaviors: IBehaviorRepository;
  readonly questions: IQuestionRepository;
  readonly assignments: IAssignmentRepository;
  readonly sessions: ISessionRepository;
  readonly auditLogs: IAuditLogRepository;
  readonly clock: IClock;
  readonly idGenerator: IIdGenerator;
}

export interface ConsultancyTenantSummary {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly branding: TenantBranding;
  readonly isActiveTenant: boolean;
  readonly createdAt: number;
  readonly metrics: {
    readonly projectCount: number;
    readonly userCount: number;
    readonly totalAssignments: number;
    readonly completedAssignments: number;
    readonly completionRate: number;
  };
}

export interface CreateConsultancyTenantCommand {
  readonly name: string;
  readonly subtitle?: string | undefined;
  readonly badgeText?: string | undefined;
  readonly themePalette?: BrandThemePalette | undefined;
  readonly cloneFromProjectId?: string | undefined;
  readonly initialProjectName?: string | undefined;
}

export interface CreateConsultancyTenantResult {
  readonly tenant: {
    readonly id: string;
    readonly name: string;
    readonly slug: string;
    readonly brandingJson: string | null;
    readonly branding: TenantBranding;
  };
  readonly clonedProject: CloneProjectResult | null;
}

export interface SwitchTenantResult {
  readonly activeTenantId: string;
  readonly activeTenantName: string;
  readonly tenant: {
    readonly id: string;
    readonly name: string;
    readonly slug: string;
    readonly brandingJson: string | null;
    readonly branding: TenantBranding;
  };
}

export interface CloneProjectToTenantCommand {
  readonly targetTenantId: string;
  readonly name: string;
  readonly description?: string | null | undefined;
  readonly status?: 'DRAFT' | 'ACTIVE' | undefined;
}

function slugifyTenantName(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base.length >= 2 ? base : 'org';
}

function deriveBadgeText(name: string): string {
  const letters = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
  if (letters.length >= 2) return letters.slice(0, 3);
  return '360';
}

/**
 * Pure domain service for SuperAdmin Multi-Company Consultancy mode (CONSULT-01).
 *
 * Security contract:
 * - Only invoked after `requireAuth()` + `requireSuperadmin()`.
 * - Regular tenant `ADMIN` users receive 403 Forbidden at the HTTP boundary.
 * - All consultancy actions are recorded in `audit_logs` with zero PII.
 */
export class ConsultancyService {
  private readonly deps: ConsultancyServiceDeps;

  constructor(deps: ConsultancyServiceDeps) {
    this.deps = deps;
  }

  async listTenants(activeTenantId: string): Promise<readonly ConsultancyTenantSummary[]> {
    const allTenants = await this.deps.tenants.listAll();
    const summaries = await Promise.all(
      allTenants.map(async (tenant): Promise<ConsultancyTenantSummary> => {
        const [projects, users, assignments] = await Promise.all([
          this.deps.projects.listByTenant(tenant.id),
          this.deps.users.listByTenant(tenant.id),
          this.deps.assignments.listByTenant(tenant.id),
        ]);
        const completed = assignments.filter((a) => a.status === 'COMPLETED').length;
        const total = assignments.length;
        const completionRate = total === 0 ? 0 : Math.round((completed / total) * 10000) / 100;

        return {
          id: tenant.id,
          name: tenant.name,
          slug: tenant.slug,
          branding: resolveTenantBranding(tenant.name, tenant.brandingJson),
          isActiveTenant: tenant.id === activeTenantId,
          createdAt: tenant.createdAt,
          metrics: {
            projectCount: projects.length,
            userCount: users.filter((u) => u.isActive).length,
            totalAssignments: total,
            completedAssignments: completed,
            completionRate,
          },
        };
      }),
    );

    return summaries;
  }

  async createTenant(
    homeTenantId: string,
    activeTenantId: string,
    actorUserId: string,
    input: CreateConsultancyTenantCommand,
    requestId?: string,
  ): Promise<CreateConsultancyTenantResult> {
    const now = this.deps.clock.now();
    const cleanName = input.name.trim();
    const baseSlug = slugifyTenantName(cleanName);
    let slug = baseSlug;
    let suffix = 2;
    while (await this.deps.tenants.findBySlug(slug)) {
      slug = `${baseSlug}-${String(suffix)}`;
      suffix += 1;
    }

    const rawSubtitle = input.subtitle?.trim() ?? '';
    const rawBadgeText = input.badgeText?.trim() ?? '';
    const branding: TenantBranding = {
      organizationName: cleanName,
      subtitle: rawSubtitle.length > 0 ? rawSubtitle : 'Evaluación 360°',
      badgeText: rawBadgeText.length > 0 ? rawBadgeText : deriveBadgeText(cleanName),
      themePalette: input.themePalette ?? 'blue',
    };
    const brandingJson = serializeTenantBranding(branding);

    const createdTenant = await this.deps.tenants.create({
      id: this.deps.idGenerator.newId(),
      name: cleanName,
      slug,
      brandingJson,
      now,
    });

    let clonedProject: CloneProjectResult | null = null;
    if (input.cloneFromProjectId) {
      const source = await this.findProjectAcrossTenants(activeTenantId, input.cloneFromProjectId);
      if (!source) {
        throw new NotFoundError('El proyecto base seleccionado para clonar no existe.');
      }
      const rawInitName = input.initialProjectName?.trim() ?? '';
      clonedProject = await this.cloneProjectToTenant(
        homeTenantId,
        actorUserId,
        source.tenantId,
        source.id,
        {
          targetTenantId: createdTenant.id,
          name: rawInitName.length > 0 ? rawInitName : source.name,
          description: source.description,
          status: 'DRAFT',
        },
        requestId,
      );
    }

    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId: homeTenantId,
      actorUserId,
      action: 'CONSULTANCY_TENANT_CREATED',
      resourceType: 'tenant',
      resourceId: createdTenant.id,
      metadataJson: JSON.stringify({
        createdTenantId: createdTenant.id,
        themePalette: branding.themePalette,
        clonedFromProjectId: input.cloneFromProjectId ?? null,
      }),
      requestId: requestId ?? null,
      now,
    });

    return {
      tenant: {
        id: createdTenant.id,
        name: createdTenant.name,
        slug: createdTenant.slug,
        brandingJson: createdTenant.brandingJson,
        branding: resolveTenantBranding(createdTenant.name, createdTenant.brandingJson),
      },
      clonedProject,
    };
  }

  async switchActiveTenant(
    homeTenantId: string,
    sessionId: string,
    actorUserId: string,
    targetTenantId: string,
    requestId?: string,
  ): Promise<SwitchTenantResult> {
    const target = await this.deps.tenants.findById(targetTenantId);
    if (!target) {
      throw new NotFoundError('La empresa cliente seleccionada no existe.');
    }

    const updated = await this.deps.sessions.updateActiveTenant(homeTenantId, sessionId, target.id);
    if (!updated) {
      throw new NotFoundError('La sesión activa no fue encontrada.');
    }

    const now = this.deps.clock.now();
    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId: homeTenantId,
      actorUserId,
      action: 'CONSULTANCY_TENANT_SWITCHED',
      resourceType: 'session',
      resourceId: sessionId,
      metadataJson: JSON.stringify({
        targetTenantId: target.id,
      }),
      requestId: requestId ?? null,
      now,
    });

    return {
      activeTenantId: target.id,
      activeTenantName: target.name,
      tenant: {
        id: target.id,
        name: target.name,
        slug: target.slug,
        brandingJson: target.brandingJson,
        branding: resolveTenantBranding(target.name, target.brandingJson),
      },
    };
  }

  async cloneProjectToTenant(
    homeTenantId: string,
    actorUserId: string,
    preferredSourceTenantId: string,
    sourceProjectId: string,
    input: CloneProjectToTenantCommand,
    requestId?: string,
  ): Promise<CloneProjectResult> {
    const sourceProject = await this.findProjectAcrossTenants(preferredSourceTenantId, sourceProjectId);
    if (!sourceProject) {
      throw new NotFoundError('El proyecto origen no existe.');
    }

    const targetTenant = await this.deps.tenants.findById(input.targetTenantId);
    if (!targetTenant) {
      throw new NotFoundError('La empresa destino no existe.');
    }

    const cleanName = input.name.trim();
    const duplicate = await this.deps.projects.findByName(targetTenant.id, cleanName);
    if (duplicate) {
      throw new ConflictError('Ya existe un proyecto con ese nombre en la empresa destino.');
    }

    const sourceTenantId = sourceProject.tenantId;
    const sourceCompetencies = await this.deps.competencies.listForProject(sourceTenantId, sourceProject.id);
    const sourceCompIds = sourceCompetencies.map((c) => c.id);
    const [sourceBehaviors, sourceQuestions] = await Promise.all([
      this.deps.behaviors.listByCompetencyIds(sourceTenantId, sourceCompIds),
      this.deps.questions.listByCompetencyIds(sourceTenantId, sourceCompIds),
    ]);

    const now = this.deps.clock.now();
    const status: ProjectStatus = input.status ?? 'DRAFT';
    const rawDesc = input.description?.trim() ?? '';
    const newProject = await this.deps.projects.create({
      id: this.deps.idGenerator.newId(),
      tenantId: targetTenant.id,
      name: cleanName,
      description:
        input.description === undefined ? sourceProject.description : rawDesc.length > 0 ? rawDesc : null,
      status,
      weightsJson: sourceProject.weightsJson,
      scaleLabelsJson: sourceProject.scaleLabelsJson,
      benchmarkGroup: sourceProject.benchmarkGroup ?? null,
      now,
    });

    let competenciesCloned = 0;
    let behaviorsCloned = 0;
    let questionsCloned = 0;

    try {
      const compIdMap = new Map<string, string>();
      for (const comp of sourceCompetencies) {
        const clonedComp = await this.deps.competencies.create({
          id: this.deps.idGenerator.newId(),
          tenantId: targetTenant.id,
          projectId: newProject.id,
          name: comp.name,
          description: comp.description,
          displayOrder: comp.displayOrder,
          now,
        });
        compIdMap.set(comp.id, clonedComp.id);
        competenciesCloned += 1;
      }

      const behIdMap = new Map<string, string>();
      for (const beh of sourceBehaviors) {
        const mappedCompId = compIdMap.get(beh.competencyId);
        if (!mappedCompId) continue;
        const clonedBeh = await this.deps.behaviors.create({
          id: this.deps.idGenerator.newId(),
          tenantId: targetTenant.id,
          competencyId: mappedCompId,
          name: beh.name,
          description: beh.description,
          sortOrder: beh.sortOrder,
          now,
        });
        behIdMap.set(beh.id, clonedBeh.id);
        behaviorsCloned += 1;
      }

      for (const q of sourceQuestions) {
        const mappedCompId = compIdMap.get(q.competencyId);
        if (!mappedCompId) continue;
        const mappedBehId = q.behaviorId ? (behIdMap.get(q.behaviorId) ?? null) : null;
        await this.deps.questions.create({
          id: this.deps.idGenerator.newId(),
          tenantId: targetTenant.id,
          competencyId: mappedCompId,
          behaviorId: mappedBehId,
          prompt: q.prompt,
          type: q.type,
          scaleMin: q.scaleMin,
          scaleMax: q.scaleMax,
          targetScore: q.targetScore,
          isRequired: q.isRequired,
          displayOrder: q.displayOrder,
          now,
        });
        questionsCloned += 1;
      }
    } catch (err) {
      await this.deps.projects.delete(targetTenant.id, newProject.id);
      throw err;
    }

    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId: homeTenantId,
      actorUserId,
      action: 'CONSULTANCY_PROJECT_CLONED_CROSS_TENANT',
      resourceType: 'project',
      resourceId: newProject.id,
      metadataJson: JSON.stringify({
        sourceTenantId,
        sourceProjectId: sourceProject.id,
        targetTenantId: targetTenant.id,
        competenciesCloned,
        behaviorsCloned,
        questionsCloned,
      }),
      requestId: requestId ?? null,
      now,
    });

    return {
      project: {
        ...newProject,
        weights: resolveProjectWeights(newProject.weightsJson),
        scaleLabels: resolveProjectScaleLabels(newProject.scaleLabelsJson),
      },
      cloned: {
        sourceProjectId: sourceProject.id,
        competenciesCloned,
        behaviorsCloned,
        questionsCloned,
      },
    };
  }

  private async findProjectAcrossTenants(preferredTenantId: string, projectId: string) {
    const inPreferred = await this.deps.projects.findById(preferredTenantId, projectId);
    if (inPreferred) return inPreferred;
    const allTenants = await this.deps.tenants.listAll();
    for (const t of allTenants) {
      if (t.id === preferredTenantId) continue;
      const found = await this.deps.projects.findById(t.id, projectId);
      if (found) return found;
    }
    return null;
  }
}
