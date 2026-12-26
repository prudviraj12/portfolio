import { PGlite } from '@electric-sql/pglite';
import { createPgConfig } from '@electric-sql/pglite/node-postgres';
import type * as Pg from 'pg';
import type { ClientConfig, PoolConfig } from 'pg';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { openPostgres } from '@/server/db/drivers';
import { NeedsMigrationError } from '@/server/db/errors';
import { countPendingMigrations } from '@/server/db/migrations';
import { contentEntry } from '@/server/db/schema';

/**
 * There is no PostgreSQL server here. The real `pg` package talks to the PostgreSQL inside PGlite instead, which
 * runs the same queries, migrations and lock, but not a network connection.
 */
let server: PGlite;

/** A connection to the PGlite above, in the form `pg` expects. */
function localConnection(): object {
  const config = createPgConfig(server);
  const { connection } = config;
  const parse = connection.parse.bind(connection);
  /* `pg` passes its value parsers here, while the adapter expects a list and stops working. */
  connection.parse = (query: object) => parse({ ...query, types: undefined });
  return { ...config, connectionString: undefined };
}

vi.mock('pg', async (importOriginal) => {
  const pg = await importOriginal<typeof Pg>();
  return {
    ...pg,
    Pool: class extends pg.Pool {
      constructor(config: PoolConfig) {
        super({ ...config, ...localConnection() } as PoolConfig);
      }
    },
    Client: class extends pg.Client {
      constructor(config: ClientConfig) {
        super({ ...config, ...localConnection() } as ClientConfig);
      }
    },
  };
});

beforeAll(async () => {
  server = await PGlite.create();
});
afterAll(() => server.close());

it('refuses a database without tables, creates them when allowed, and then opens without asking', async () => {
  await expect(openPostgres('postgres://unused', false)).rejects.toBeInstanceOf(NeedsMigrationError);

  const first = await openPostgres('postgres://unused', true);
  expect(first.driver).toBe('postgresql');
  expect(await countPendingMigrations(first.db)).toBe(0);
  await first.db.insert(contentEntry).values({ kind: 'project', slug: 'one', published: { any: 'thing' } });
  await first.close();

  const second = await openPostgres('postgres://unused', false);
  const [row] = await second.db.select().from(contentEntry);
  expect(row).toMatchObject({ slug: 'one', published: { any: 'thing' }, version: 1, origin: 'owner' });
  expect(row?.createdAt).toBeInstanceOf(Date);
  await second.close();
});
