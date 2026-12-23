import type { Bindings } from '../infra/config';
import { createApp } from './app';

/**
 * Cloudflare Workers entrypoint. Only `/api/*` reaches the Worker
 * (`assets.run_worker_first` in wrangler.jsonc); the SPA is served by Static Assets.
 */
const app = createApp();

export default {
  fetch: (request, env, ctx) => app.fetch(request, env, ctx),
} satisfies ExportedHandler<Bindings>;
