import { defineConfig } from 'vitest/config';

/**
 * Tests run on Node.js 22 (not workerd) on purpose: the API must stay portable
 * to Node.js. The Hono app is exercised in-process via `app.request()`.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{ts,tsx}'],
    restoreMocks: true,
    clearMocks: true,
  },
});
