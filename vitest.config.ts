import path from 'node:path';
import { defineConfig } from 'vitest/config';

const fromHere = (...parts: string[]) => path.resolve(import.meta.dirname, ...parts);

/**
 * Tests ending in .ts run in Node, tests ending in .tsx in a simulated browser. No test reads .env files, and the
 * setup file makes sure that none of them can open the real database.
 */
export default defineConfig({
  resolve: {
    alias: {
      '@': fromHere('src'),
      /* The real package throws unless it is loaded by a React server. */
      'server-only': fromHere('node_modules/server-only/empty.js'),
    },
  },
  test: {
    /* Every worker may hold a whole PostgreSQL in memory. */
    maxWorkers: 2,
    testTimeout: 20_000,
    hookTimeout: 60_000,
    unstubEnvs: true,
    unstubGlobals: true,
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: ['tests/unit/**/*.test.ts'],
          setupFiles: [fromHere('tests/helpers/setup-node.ts')],
        },
      },
      {
        extends: true,
        test: { name: 'browser', environment: 'jsdom', include: ['tests/unit/**/*.test.tsx'] },
      },
    ],
  },
});
