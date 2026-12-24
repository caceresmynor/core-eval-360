import { build } from 'vite';

/**
 * Bundles the portable Node.js 22 entrypoint (`src/infra/runtime/node-server.ts`)
 * into `dist/node/node-server.js` using Vite's SSR builder without touching the
 * Cloudflare Workers build (`vite.config.ts`).
 */
await build({
  configFile: false,
  build: {
    ssr: 'src/infra/runtime/node-server.ts',
    outDir: 'dist/node',
    emptyOutDir: true,
    sourcemap: false,
    rolldownOptions: {
      external: [/^node:/, '@hono/node-server'],
    },
  },
});
