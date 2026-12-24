import type { ILogger } from '../domain/ports/logger';
import type { AppConfig, Bindings } from '../infra/config';
import type { AppContainer } from '../infra/container';
import type { Session, Tenant, User } from '../shared/entities';

/** Per-request variables available through `c.var` / `c.get()`. */
export interface AppVariables {
  requestId: string;
  logger: ILogger;
  config: AppConfig;
  container: AppContainer;
  authUser?: User;
  authSession?: Session;
  authTenant?: Tenant;
  tenantId?: string;
}

/** Hono environment type for the whole API. */
export interface AppEnv {
  Bindings: Bindings;
  Variables: AppVariables;
}
