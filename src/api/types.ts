import type { ILogger } from '../domain/ports/logger';
import type { AppConfig, Bindings } from '../infra/config';
import type { AppContainer } from '../infra/container';

/** Per-request variables available through `c.var` / `c.get()`. */
export interface AppVariables {
  requestId: string;
  logger: ILogger;
  config: AppConfig;
  container: AppContainer;
}

/** Hono environment type for the whole API. */
export interface AppEnv {
  Bindings: Bindings;
  Variables: AppVariables;
}
