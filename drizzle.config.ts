import { defineConfig } from 'drizzle-kit';

/**
 * Only `npm run db:generate` uses this. Migrations are applied by the site itself (local database) or by
 * `npm run db:migrate` (PostgreSQL), so no connection details belong here.
 */
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/server/db/schema.ts',
  out: './drizzle',
});
