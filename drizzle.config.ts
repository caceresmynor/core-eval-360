import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'sqlite',
  schema: './src/infra/db/d1/schema.sqlite.ts',
  out: './migrations',
  strict: true,
  verbose: true,
});
