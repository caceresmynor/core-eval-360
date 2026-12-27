import { isBrandThemePalette, resolveTenantBranding, serializeTenantBranding } from '../../shared/branding';
import type { BrandThemePalette, TenantBranding } from '../../shared/types';
import { NotFoundError, ValidationError } from '../errors';
import type { IClock } from '../ports/clock';
import type { IIdGenerator } from '../ports/id-generator';
import type { IAuditLogRepository, ITenantRepository } from '../ports/repositories';

export interface BrandingServiceDeps {
  readonly tenants: ITenantRepository;
  readonly auditLogs: IAuditLogRepository;
  readonly clock: IClock;
  readonly idGenerator: IIdGenerator;
}

export interface UpdateBrandingCommand {
  readonly organizationName: string;
  readonly subtitle: string;
  readonly badgeText: string;
  readonly themePalette: BrandThemePalette;
}

const BADGE_PATTERN = /^[A-Za-z0-9]{1,4}$/;

/**
 * Pure domain service for live Tenant White-Label branding (`tenants.name` + `tenants.branding_json`).
 */
export class BrandingService {
  private readonly deps: BrandingServiceDeps;

  constructor(deps: BrandingServiceDeps) {
    this.deps = deps;
  }

  async getBranding(tenantId: string): Promise<TenantBranding> {
    const tenant = await this.deps.tenants.findById(tenantId);
    if (!tenant) {
      throw new NotFoundError('La organización solicitada no existe.');
    }
    return resolveTenantBranding(tenant.name, tenant.brandingJson);
  }

  async updateBranding(
    tenantId: string,
    actorUserId: string,
    input: UpdateBrandingCommand,
    requestId?: string,
  ): Promise<TenantBranding> {
    const existing = await this.deps.tenants.findById(tenantId);
    if (!existing) {
      throw new NotFoundError('La organización solicitada no existe.');
    }

    const organizationName = input.organizationName.trim();
    const subtitle = input.subtitle.trim();
    const badgeText = input.badgeText.trim();

    if (organizationName.length < 2 || organizationName.length > 80) {
      throw new ValidationError('El nombre de la organización debe tener entre 2 y 80 caracteres.');
    }
    if (subtitle.length < 2 || subtitle.length > 80) {
      throw new ValidationError('El subtítulo debe tener entre 2 y 80 caracteres.');
    }
    if (!BADGE_PATTERN.test(badgeText)) {
      throw new ValidationError('La insignia debe contener de 1 a 4 caracteres alfanuméricos.');
    }
    if (!isBrandThemePalette(input.themePalette)) {
      throw new ValidationError('La paleta corporativa seleccionada no es válida.');
    }

    const serialized = serializeTenantBranding({
      subtitle,
      badgeText,
      themePalette: input.themePalette,
    });

    const now = this.deps.clock.now();
    const updated = await this.deps.tenants.updateNameAndBranding(
      tenantId,
      organizationName,
      serialized,
      now,
    );
    if (!updated) {
      throw new NotFoundError('La organización solicitada no existe.');
    }

    await this.deps.auditLogs.append({
      id: this.deps.idGenerator.newId(),
      tenantId,
      actorUserId,
      action: 'ADMIN_BRANDING_UPDATED',
      resourceType: 'tenant',
      resourceId: tenantId,
      metadataJson: JSON.stringify({
        themePalette: input.themePalette,
        organizationNameUpdated: existing.name !== organizationName,
      }),
      requestId: requestId ?? null,
      now,
    });

    return resolveTenantBranding(updated.name, updated.brandingJson);
  }
}
