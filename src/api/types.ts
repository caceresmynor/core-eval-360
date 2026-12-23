import type { ILogger } from '../domain/ports/logger';
import type { AppConfig, Bindings } from '../infra/config';

/** Per-request variables available through `c.var` / `c.get()`. */
export interface AppVariables {
  requestId: string;
  logger: ILogger;
  config: AppConfig;
}

/** Hono environment type for the whole API. */
export interface AppEnv {
  Bindings: Bindings;
  Variables: AppVariables;
}
