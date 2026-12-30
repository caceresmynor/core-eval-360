import { getBrandPaletteHex, resolveTenantBranding } from '../../shared/branding';
import { AUTH } from '../../shared/constants';
import { resolveProjectScaleLabels } from '../../shared/scale-labels';
import type {
  AssignmentRelationship,
  AssignmentStatus,
  DistributionChannel,
  PerspectiveWeights,
  ProjectStatus,
  ScaleLabels,
  UserRole,
} from '../../shared/types';
import { resolveProjectWeights } from '../../shared/weights';
import { NotFoundError, ValidationError } from '../errors';
import type { IClock } from '../ports/clock';
import type { ICryptoService } from '../ports/crypto';
import type { IIdGenerator } from '../ports/id-generator';
import type { IMailer, MailDeliveryStatus } from '../ports/mailer';
import type {
  IAssignmentRepository,
  IAuditLogRepository,
  IMagicLinkRepository,
  IProjectRepository,
  ITenantRepository,
  IUserRepository,
} from '../ports/repositories';
import { buildWhatsAppUrl } from './whatsapp-link';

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
  readonly weights: PerspectiveWeights;
  readonly scaleLabels: ScaleLabels | null;
  readonly benchmarkGroup: string | null;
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
    readonly phone: string | null;
    readonly whatsappOnly: boolean;
    readonly department: string | null;
    readonly position: string | null;
    readonly role: UserRole;
  };
  readonly evaluatee: {
    readonly id: string;
    readonly name: string;
    readonly email: string;
    readonly phone: string | null;
    readonly whatsappOnly: boolean;
    readonly department: string | null;
    readonly position: string | null;
    readonly role: UserRole;
  };
  readonly relationship: AssignmentRelationship;
  readonly status: AssignmentStatus;
  readonly completedAt: number | null;
}

export interface AdminPendingEvaluatorSummary {
  readonly evaluatorId: string;
  readonly evaluatorName: string;
  readonly evaluatorEmail: string;
  readonly evaluatorPhone: string | null;
  readonly whatsappOnly: boolean;
  readonly department: string | null;
  readonly pendingCount: number;
}

export interface AdminProjectDetail extends AdminProjectSummary {
  readonly assignments: readonly AdminAssignmentItem[];
  readonly pendingEvaluators: readonly AdminPendingEvaluatorSummary[];
}

export interface IssuedMagicLinkItem {
  readonly evaluatorId: string;
  readonly evaluatorName: string;
  readonly evaluatorEmail: string;
  readonly evaluatorPhone: string | null;
  readonly whatsappOnly: boolean;
  readonly pendingAssignments: number;
  readonly pendingCount: number;
  readonly emailStatus?: MailDeliveryStatus;
  readonly errorReason?: string;
  readonly previewUrl?: string;
  readonly magicLinkUrl?: string;
  readonly whatsappUrl?: string;
}

export interface IssueProjectMagicLinksResult {
  readonly projectId: string;
  readonly channel: DistributionChannel;
  readonly isReminder: boolean;
  readonly issuedCount: number;
  readonly sentCount: number;
  readonly previewCount: number;
  readonly failedCount: number;
  readonly skippedWhatsappOnlyCount: number;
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
 * Pure domain service for the Admin Project & Multi-Channel Distribution Panel (BACK-03, DIST-01, CONSULT-01).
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
        weights: resolveProjectWeights(p.weightsJson),
        scaleLabels: resolveProjectScaleLabels(p.scaleLabelsJson),
        benchmarkGroup: p.benchmarkGroup ?? null,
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
    const pendingByEvaluator = new Map<
      string,
      {
        evaluatorId: string;
        evaluatorName: string;
        evaluatorEmail: string;
        evaluatorPhone: string | null;
        whatsappOnly: boolean;
        department: string | null;
        pendingCount: number;
      }
    >();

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
          phone: evaluator.phone,
          whatsappOnly: evaluator.whatsappOnly === true,
          department: evaluator.department ?? null,
          position: evaluator.position ?? null,
          role: evaluator.role,
        },
        evaluatee: {
          id: evaluatee.id,
          name: evaluatee.name,
          email: evaluatee.email,
          phone: evaluatee.phone,
          whatsappOnly: evaluatee.whatsappOnly === true,
          department: evaluatee.department ?? null,
          position: evaluatee.position ?? null,
          role: evaluatee.role,
        },
        relationship: asgn.relationship,
        status: asgn.status,
        completedAt: asgn.completedAt,
      });

      if (asgn.status === 'PENDING' && evaluator.isActive) {
        const existing = pendingByEvaluator.get(evaluator.id);
        if (existing) {
          existing.pendingCount += 1;
        } else {
          pendingByEvaluator.set(evaluator.id, {
            evaluatorId: evaluator.id,
            evaluatorName: evaluator.name,
            evaluatorEmail: evaluator.email,
            evaluatorPhone: evaluator.phone,
            whatsappOnly: evaluator.whatsappOnly === true,
            department: evaluator.department ?? null,
            pendingCount: 1,
          });
        }
      }
    }

    const pendingEvaluators = [...pendingByEvaluator.values()].sort((a, b) =>
      a.evaluatorName.localeCompare(b.evaluatorName, 'es'),
    );

    return {
      id: project.id,
      name: project.name,
      description: project.description,
      status: project.status,
      weights: resolveProjectWeights(project.weightsJson),
      scaleLabels: resolveProjectScaleLabels(project.scaleLabelsJson),
      benchmarkGroup: project.benchmarkGroup ?? null,
      startsAt: project.startsAt,
      endsAt: project.endsAt,
      createdAt: project.createdAt,
      metrics: computeMetrics(projectAssignments.length, completed),
      assignments: items,
      pendingEvaluators,
    };
  }

  async issueProjectMagicLinks(
    tenantId: string,
    actorUserId: string,
    projectId: string,
    options: {
      readonly evaluatorId?: string | undefined;
      readonly evaluatorIds?: readonly string[] | undefined;
      readonly channel?: DistributionChannel | undefined;
      readonly isReminder?: boolean | undefined;
      readonly baseUrl: string;
      readonly requestId?: string | undefined;
    },
  ): Promise<IssueProjectMagicLinksResult> {
    const channel: DistributionChannel = options.channel ?? 'email';
    const isReminder = options.isReminder === true;

    const [tenant, project] = await Promise.all([
      this.deps.tenants.findById(tenantId),
      this.deps.projects.findById(tenantId, projectId),
    ]);
    if (!tenant || !project) {
      throw new NotFoundError('El proyecto solicitado no existe.');
    }

    const selectedIdSet =
      options.evaluatorIds && options.evaluatorIds.length > 0 ? new Set(options.evaluatorIds) : null;

    const projectAssignments = await this.deps.assignments.listByProject(tenantId, project.id);
    const pendingByEvaluator = new Map<string, number>();

    for (const asgn of projectAssignments) {
      if (asgn.status !== 'PENDING') continue;
      if (options.evaluatorId && asgn.evaluatorId !== options.evaluatorId) continue;
      if (selectedIdSet && !selectedIdSet.has(asgn.evaluatorId)) continue;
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
    const ttlMs = AUTH.adminMagicLinkTtlMs;
    const expiresInMinutes = Math.round(ttlMs / 60_000);
    const sendEmail = channel === 'email' || channel === 'both';
    const buildWhatsapp = channel === 'whatsapp' || channel === 'both';

    if (options.evaluatorId && channel === 'email') {
      const singleTarget = activeEvaluators.find((e) => e.id === options.evaluatorId);
      if (singleTarget?.whatsappOnly === true) {
        throw new ValidationError(
          'Este evaluador es Solo-WhatsApp y no tiene correo corporativo. Usa WhatsApp o Copiar enlace.',
        );
      }
    }

    const issuedLinks: IssuedMagicLinkItem[] = [];
    let sentCount = 0;
    let previewCount = 0;
    let failedCount = 0;
    let skippedWhatsappOnlyCount = 0;

    for (const evaluator of activeEvaluators) {
      const isWhatsappOnly = evaluator.whatsappOnly === true;

      // Bulk/selective email-only reminders automatically skip WhatsApp-only evaluators.
      if (isWhatsappOnly && sendEmail && !buildWhatsapp) {
        skippedWhatsappOnlyCount += 1;
        continue;
      }

      const rawToken = this.deps.crypto.generateToken();
      const tokenHash = await this.deps.crypto.sha256Hex(rawToken);
      const tokenId = this.deps.idGenerator.newId();

      await this.deps.magicLinks.create({
        id: tokenId,
        tenantId,
        userId: evaluator.id,
        tokenHash,
        expiresAt: now + ttlMs,
        createdIpHash: null,
        now,
      });

      const magicLinkUrl = `${baseUrl}/auth/verify?token=${encodeURIComponent(rawToken)}`;
      const pendingCount = pendingByEvaluator.get(evaluator.id) ?? 0;

      let emailStatus: MailDeliveryStatus | undefined;
      let errorReason: string | undefined;
      let previewUrl: string | undefined;

      const branding = resolveTenantBranding(tenant.name, tenant.brandingJson);
      const paletteHex = getBrandPaletteHex(branding.themePalette);

      if (sendEmail && isWhatsappOnly) {
        skippedWhatsappOnlyCount += 1;
      } else if (sendEmail) {
        const dispatch = await this.deps.mailer.sendMagicLink({
          toEmail: evaluator.email,
          toName: evaluator.name,
          tenantName: branding.organizationName,
          magicLinkUrl,
          expiresInMinutes,
          projectName: project.name,
          isReminder,
          pendingAssignments: pendingCount,
          brandColorHex: paletteHex.primary,
          brandSoftBgHex: paletteHex.softBg,
          brandSoftTextHex: paletteHex.softText,
        });
        emailStatus = dispatch.status;
        if (dispatch.status === 'sent') sentCount += 1;
        else if (dispatch.status === 'preview') previewCount += 1;
        else failedCount += 1;

        if (dispatch.errorReason !== undefined) {
          errorReason = dispatch.errorReason;
        }
        if (this.deps.emailMode === 'preview' && dispatch.previewUrl !== undefined) {
          previewUrl = dispatch.previewUrl;
        }
      }

      const whatsappUrl = buildWhatsapp
        ? buildWhatsAppUrl({
            tenantName: tenant.name,
            evaluatorName: evaluator.name,
            projectName: project.name,
            pendingCount,
            magicLinkUrl,
            phone: evaluator.phone,
            isReminder,
          })
        : undefined;

      issuedLinks.push({
        evaluatorId: evaluator.id,
        evaluatorName: evaluator.name,
        evaluatorEmail: evaluator.email,
        evaluatorPhone: evaluator.phone,
        whatsappOnly: isWhatsappOnly,
        pendingAssignments: pendingCount,
        pendingCount,
        ...(emailStatus !== undefined ? { emailStatus } : {}),
        ...(errorReason !== undefined ? { errorReason } : {}),
        ...(previewUrl !== undefined ? { previewUrl } : {}),
        ...(buildWhatsapp ? { magicLinkUrl } : {}),
        ...(whatsappUrl !== undefined ? { whatsappUrl } : {}),
      });
    }

    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId,
      actorUserId,
      action: isReminder ? 'ADMIN_REMINDERS_SENT' : 'ADMIN_MAGIC_LINKS_ISSUED',
      resourceType: 'project',
      resourceId: project.id,
      metadataJson: JSON.stringify({
        channel,
        isReminder,
        issuedCount: issuedLinks.length,
        sentCount,
        previewCount,
        failedCount,
        skippedWhatsappOnlyCount,
        scopedEvaluator: Boolean(options.evaluatorId),
        selectiveCount: selectedIdSet ? selectedIdSet.size : null,
        mode: this.deps.emailMode,
      }),
      requestId: options.requestId ?? null,
      now,
    });

    const includeLinks = this.deps.emailMode === 'preview' || buildWhatsapp || issuedLinks.length > 0;

    return {
      projectId: project.id,
      channel,
      isReminder,
      issuedCount: issuedLinks.length,
      sentCount,
      previewCount,
      failedCount,
      skippedWhatsappOnlyCount,
      mode: this.deps.emailMode,
      ...(includeLinks ? { links: issuedLinks } : {}),
    };
  }
}
