import { CONTENT_SCHEMAS, type ContentKind } from '@/content/schema';
import { seedMissing, seedTextOf } from '@/server/content/seed';
import { databaseName, withDatabase } from './lib/database';
import { run } from './lib/run';

const nameOf = ({ kind, slug }: { kind: ContentKind; slug: string }) => `${kind} ${slug}`;

/** Adds starting content that has no entry yet. Edited and deleted entries are left alone. */
void run(() =>
  withDatabase(async ({ db }) => {
    const added = await seedMissing(db);
    if (added.length === 0) {
      console.log(`Nothing to add. Every starting text already has an entry in ${databaseName()}.`);
      return;
    }
    console.log(`Added and published ${added.length} of the starting texts in ${databaseName()}:`);
    for (const entry of added) console.log(`  ${nameOf(entry)}`);

    const misfits = added.filter(
      ({ kind, slug }) => !CONTENT_SCHEMAS[kind].safeParse(seedTextOf(kind, slug)).success,
    );
    if (misfits.length > 0) {
      console.warn(`These do not fit the content format and need a correction before they can be edited:`);
      for (const entry of misfits) console.warn(`  ${nameOf(entry)}`);
    }
  }),
);
