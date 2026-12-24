import { AUTH } from '../../shared/constants';
import type { AssignmentRelationship, AssignmentStatus, ProjectStatus, UserRole } from '../../shared/types';
import { NotFoundError, ValidationError } from '../errors';
import type { IClock } from '../ports/clock';
import type { ICryptoService } from '../ports/crypto';
import type { IIdGenerator } from '../ports/id-generator';
import type { IMailer } from '../ports/mailer';
import type {
  IAssignmentRepository,
  IAuditLogRepository,
  IMagicLinkRepository,
  IProjectRepository,
  ITenantRepository,
  IUserRepository,
} from '../ports/repositories';

export interface AdminProjectServiceDeps {
  readonly tenants: ITenantRepository;
  readonly projects: IProjectRepository;
  readonly assignments: IAssignmentRepository;
  readonly users: IUserRepository;
  readonly magicLinks: IMagicLinkRepository;
  readonly auditLogs: IAuditLogRepository;
  readonly crypto: ICryptoService;
  readonly mailer: IMailer;
  readonly clock: IClock;
  readonly idGenerator: IIdGenerator;
  readonly emailMode: 'preview' | 'resend';
}

export interface ProjectMetrics {
  readonly totalAssignments: number;
  readonly completedAssignments: number;
  readonly pendingAssignments: number;
  readonly completionRate: number;
}

export interface AdminProjectSummary {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly status: ProjectStatus;
  readonly startsAt: number | null;
  readonly endsAt: number | null;
  readonly createdAt: number;
  readonly metrics: ProjectMetrics;
}

export interface AdminAssignmentItem {
  readonly id: string;
  readonly evaluator: {
    readonly id: string;
    readonly name: string;
    readonly email: string;
    readonly role: UserRole;
  };
  readonly evaluatee: {
    readonly id: string;
    readonly name: string;
    readonly email: string;
    readonly role: UserRole;
  };
  readonly relationship: AssignmentRelationship;
  readonly status: AssignmentStatus;
  readonly completedAt: number | null;
}

export interface AdminProjectDetail extends AdminProjectSummary {
  readonly assignments: readonly AdminAssignmentItem[];
}

export interface IssuedMagicLinkItem {
  readonly evaluatorId: string;
  readonly evaluatorName: string;
  readonly evaluatorEmail: string;
  readonly pendingAssignments: number;
  readonly previewUrl?: string;
}

export interface IssueProjectMagicLinksResult {
  readonly projectId: string;
  readonly issuedCount: number;
  readonly mode: 'preview' | 'resend';
  readonly links?: readonly IssuedMagicLinkItem[];
}

function computeMetrics(total: number, completed: number): ProjectMetrics {
  const pending = Math.max(0, total - completed);
  const completionRate = total === 0 ? 0 : Math.round((completed / total) * 10000) / 100;
  return {
    totalAssignments: total,
    completedAssignments: completed,
    pendingAssignments: pending,
    completionRate,
  };
}

/**
 * Pure domain service for the Admin Project & Magic-Link Panel (BACK-03).
 * Every operation is strictly scoped to `tenantId`.
 */
export class AdminProjectService {
  private readonly deps: AdminProjectServiceDeps;

  constructor(deps: AdminProjectServiceDeps) {
    this.deps = deps;
  }

  async listProjects(tenantId: string): Promise<readonly AdminProjectSummary[]> {
    const [projects, allAssignments] = await Promise.all([
      this.deps.projects.listByTenant(tenantId),
      this.deps.assignments.listByTenant(tenantId),
    ]);

    const counts = new Map<string, { total: number; completed: number }>();
    for (const asgn of allAssignments) {
      const current = counts.get(asgn.projectId) ?? { total: 0, completed: 0 };
      current.total += 1;
      if (asgn.status === 'COMPLETED') current.completed += 1;
      counts.set(asgn.projectId, current);
    }

    return projects.map((p) => {
      const c = counts.get(p.id) ?? { total: 0, completed: 0 };
      return {
        id: p.id,
        name: p.name,
        description: p.description,
        status: p.status,
        startsAt: p.startsAt,
        endsAt: p.endsAt,
        createdAt: p.createdAt,
        metrics: computeMetrics(c.total, c.completed),
      };
    });
  }

  async getProjectDetail(tenantId: string, projectId: string): Promise<AdminProjectDetail> {
    const project = await this.deps.projects.findById(tenantId, projectId);
    if (!project) {
      throw new NotFoundError('El proyecto solicitado no existe.');
    }

    const projectAssignments = await this.deps.assignments.listByProject(tenantId, project.id);
    const userIds = projectAssignments.flatMap((a) => [a.evaluatorId, a.evaluateeId]);
    const users = await this.deps.users.findByIds(tenantId, userIds);
    const userMap = new Map(users.map((u) => [u.id, u]));

    let completed = 0;
    const items: AdminAssignmentItem[] = [];
    for (const asgn of projectAssignments) {
      if (asgn.status === 'COMPLETED') completed += 1;
      const evaluator = userMap.get(asgn.evaluatorId);
      const evaluatee = userMap.get(asgn.evaluateeId);
      if (!evaluator || !evaluatee) continue;
      items.push({
        id: asgn.id,
        evaluator: {
          id: evaluator.id,
          name: evaluator.name,
          email: evaluator.email,
          role: evaluator.role,
        },
        evaluatee: {
          id: evaluatee.id,
          name: evaluatee.name,
          email: evaluatee.email,
          role: evaluatee.role,
        },
        relationship: asgn.relationship,
        status: asgn.status,
        completedAt: asgn.completedAt,
      });
    }

    return {
      id: project.id,
      name: project.name,
      description: project.description,
      status: project.status,
      startsAt: project.startsAt,
      endsAt: project.endsAt,
      createdAt: project.createdAt,
      metrics: computeMetrics(projectAssignments.length, completed),
      assignments: items,
    };
  }

  async issueProjectMagicLinks(
    tenantId: string,
    actorUserId: string,
    projectId: string,
    options: {
      readonly evaluatorId?: string | undefined;
      readonly baseUrl: string;
      readonly requestId?: string | undefined;
    },
  ): Promise<IssueProjectMagicLinksResult> {
    const [tenant, project] = await Promise.all([
      this.deps.tenants.findById(tenantId),
      this.deps.projects.findById(tenantId, projectId),
    ]);
    if (!tenant || !project) {
      throw new NotFoundError('El proyecto solicitado no existe.');
    }

    const projectAssignments = await this.deps.assignments.listByProject(tenantId, project.id);
    const pendingByEvaluator = new Map<string, number>();

    for (const asgn of projectAssignments) {
      if (asgn.status !== 'PENDING') continue;
      if (options.evaluatorId && asgn.evaluatorId !== options.evaluatorId) continue;
      pendingByEvaluator.set(asgn.evaluatorId, (pendingByEvaluator.get(asgn.evaluatorId) ?? 0) + 1);
    }

    if (options.evaluatorId && !pendingByEvaluator.has(options.evaluatorId)) {
      const target = await this.deps.users.findById(tenantId, options.evaluatorId);
      if (!target) {
        throw new NotFoundError('El evaluador especificado no existe en tu organización.');
      }
      throw new ValidationError('El evaluador no tiene asignaciones pendientes en este proyecto.');
    }

    const evaluatorIds = [...pendingByEvaluator.keys()];
    const evaluators = await this.deps.users.findByIds(tenantId, evaluatorIds);
    const activeEvaluators = evaluators.filter((u) => u.isActive);

    const now = this.deps.clock.now();
    const baseUrl = options.baseUrl.replace(/\/+$/, '');
    const issuedLinks: IssuedMagicLinkItem[] = [];

    for (const evaluator of activeEvaluators) {
      const rawToken = this.deps.crypto.generateToken();
      const tokenHash = await this.deps.crypto.sha256Hex(rawToken);
      const tokenId = this.deps.idGenerator.newId();

      await this.deps.magicLinks.create({
        id: tokenId,
        tenantId,
        userId: evaluator.id,
        tokenHash,
        expiresAt: now + AUTH.magicLinkTtlMs,
        createdIpHash: null,
        now,
      });

      const magicLinkUrl = `${baseUrl}/auth/verify?token=${encodeURIComponent(rawToken)}`;
      const dispatch = await this.deps.mailer.sendMagicLink({
        toEmail: evaluator.email,
        toName: evaluator.name,
        tenantName: tenant.name,
        magicLinkUrl,
        expiresInMinutes: Math.round(AUTH.magicLinkTtlMs / 60_000),
        projectName: project.name,
      });

      const pendingCount = pendingByEvaluator.get(evaluator.id) ?? 0;
      issuedLinks.push(
        this.deps.emailMode === 'preview' && dispatch.previewUrl !== undefined
          ? {
              evaluatorId: evaluator.id,
              evaluatorName: evaluator.name,
              evaluatorEmail: evaluator.email,
              pendingAssignments: pendingCount,
              previewUrl: dispatch.previewUrl,
            }
          : {
              evaluatorId: evaluator.id,
              evaluatorName: evaluator.name,
              evaluatorEmail: evaluator.email,
              pendingAssignments: pendingCount,
            },
      );
    }

    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId,
      actorUserId,
      action: 'ADMIN_MAGIC_LINKS_ISSUED',
      resourceType: 'project',
      resourceId: project.id,
      metadataJson: JSON.stringify({
        issuedCount: issuedLinks.length,
        scopedEvaluator: Boolean(options.evaluatorId),
        mode: this.deps.emailMode,
      }),
      requestId: options.requestId ?? null,
      now,
    });

    return this.deps.emailMode === 'preview'
      ? {
          projectId: project.id,
          issuedCount: issuedLinks.length,
          mode: this.deps.emailMode,
          links: issuedLinks,
        }
      : {
          projectId: project.id,
          issuedCount: issuedLinks.length,
          mode: this.deps.emailMode,
        };
  }
}
