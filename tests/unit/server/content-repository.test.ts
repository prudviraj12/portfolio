import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONTENT_SCHEMAS, type ContentKind, type ContentOf, type Project } from '@/content/schema';
import { seedContent } from '@/content/seed';
import {
  createEntry,
  deleteEntry,
  discardDraft,
  EntryConflictError,
  EntryNotFoundError,
  getEntry,
  InvalidContentError,
  listEntries,
  publish,
  reorder,
  saveDraft,
  StorageAbsentError,
  unpublish,
} from '@/server/content/repository';
import { getPublishedContent } from '@/server/content/published';
import { renewSeedTexts, seedEmptyDatabase, seedMissing } from '@/server/content/seed';
import { contentEntry } from '@/server/db/schema';
import { createTestDatabase, forgetPublishedContent, type TestDatabase } from '../../helpers/db';

type SiteEvent = ContentOf<'event'>;

const [firstProject, secondProject] = seedContent.projects as [Project, Project];
const slug = firstProject.slug;
const edited: Project = { ...firstProject, headline: 'A headline only this test uses' };

let database: TestDatabase;

beforeAll(async () => {
  database = await createTestDatabase();
});
afterAll(() => database.close());
beforeEach(async () => {
  vi.restoreAllMocks();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  database.connect();
  await database.empty();
  await seedMissing(database.db);
});

const publishedProject = async (name: string) =>
  (await getPublishedContent()).projects.find((project) => project.slug === name);

const seedSize = 5 + seedContent.projects.length + seedContent.skills.length + seedContent.events.length;

describe('seeding', () => {
  it('adds every starting entry once, published and marked as seed', async () => {
    const rows = await database.db.select().from(contentEntry);
    expect(rows).toHaveLength(seedSize);
    expect(rows.every((row) => row.origin === 'seed' && row.publishedAt !== null && row.draft === null)).toBe(
      true,
    );
    expect(await seedMissing(database.db)).toEqual([]);
    expect(await database.db.select().from(contentEntry)).toEqual(rows);
  });

  it('leaves an entry alone that the owner edited', async () => {
    await saveDraft('project', slug, edited, 1);
    await publish('project', slug);
    expect(await seedMissing(database.db)).toEqual([]);
    expect((await getEntry('project', slug)).published?.headline).toBe(edited.headline);
  });

  it('never brings back an entry that the owner deleted', async () => {
    await deleteEntry('project', slug, slug);
    expect(await seedMissing(database.db)).toEqual([]);
    expect(await seedEmptyDatabase(database.db)).toEqual([]);
    expect((await listEntries('project')).map((entry) => entry.slug)).not.toContain(slug);
    expect(await publishedProject(slug)).toBeUndefined();
  });

  it('adds a single missing entry when asked, but not by itself', async () => {
    await database.db.delete(contentEntry).where(eq(contentEntry.slug, slug));
    expect(await seedEmptyDatabase(database.db)).toEqual([]);
    expect(await seedMissing(database.db)).toEqual([{ kind: 'project', slug }]);
  });

  it('adds a missing singleton by itself, because the site cannot do without it', async () => {
    await database.db.delete(contentEntry).where(eq(contentEntry.kind, 'copy'));
    expect(await seedEmptyDatabase(database.db)).toEqual([{ kind: 'copy', slug: 'main' }]);
  });

  it('has starting texts that fit their schemas', async () => {
    /* The language C has the id "c", which slugSchema calls too short. Remove this once the schema allows it. */
    const known = ['skill-cluster programming'];
    const rows = await database.db.select().from(contentEntry);
    const broken = rows
      .filter((row) => !CONTENT_SCHEMAS[row.kind].safeParse(row.published).success)
      .map((row) => `${row.kind} ${row.slug}`);
    expect(broken.filter((name) => !known.includes(name))).toEqual([]);
  });
});

describe('starting texts that a newer version of the site words differently', () => {
  const { copy } = seedContent;
  const before = {
    title: 'Six projects',
    introduction: 'Each one starts from a problem you can describe in a sentence. Pick a face.',
  };
  const older = { ...copy, projects: before };

  /** What the entry looks like in a database that an older version of the site filled. */
  const store = (values: Partial<typeof contentEntry.$inferInsert>) =>
    database.db
      .update(contentEntry)
      .set({ published: older, ...values })
      .where(eq(contentEntry.kind, 'copy'));
  const shown = async () => {
    forgetPublishedContent();
    return (await getPublishedContent()).copy;
  };

  it('uses the approved words', () => {
    expect(copy.projects).toEqual({
      title: 'Selected Work.',
      introduction: 'Ideas I’ve turned into working software.',
    });
  });

  it('replaces the old ones when the database is opened', async () => {
    await store({});
    expect((await shown()).projects).toEqual(before);
    expect(await seedEmptyDatabase(database.db)).toEqual([]);
    expect(await shown()).toEqual(copy);
    expect(await getEntry('copy')).toMatchObject({ version: 2, origin: 'seed', draft: null });
  });

  it('leaves the owner’s own words alone, also next to one that was never touched', async () => {
    const mine = { ...older, projects: { ...before, title: 'My six projects' } };
    const coding = { ...copy.coding, title: 'Written by the owner' };
    await store({ published: { ...mine, coding }, origin: 'owner', version: 7 });
    expect(await renewSeedTexts(database.db)).toEqual([{ kind: 'copy', slug: 'main' }]);
    expect(await shown()).toEqual({
      ...copy,
      coding,
      projects: { title: 'My six projects', introduction: copy.projects.introduction },
    });
    expect(await getEntry('copy')).toMatchObject({ version: 8, origin: 'owner' });
  });

  it('changes nothing at all in an entry whose words were all edited', async () => {
    const projects = { title: 'Six Projects', introduction: 'Pick a face.' };
    await store({ published: { ...older, projects }, origin: 'owner' });
    const [row] = await database.db.select().from(contentEntry).where(eq(contentEntry.kind, 'copy'));
    expect(await renewSeedTexts(database.db)).toEqual([]);
    expect((await shown()).projects).toEqual(projects);
    expect(await getEntry('copy')).toMatchObject({ version: row?.version, updatedAt: row?.updatedAt });
  });

  it('also renews a draft, which would bring the old words back when it is published', async () => {
    const closing = 'A closing line that waits in a draft';
    const draft = { ...older, achievements: { ...copy.achievements, closing } };
    await store({ draft, origin: 'owner' });
    await renewSeedTexts(database.db);
    await publish('copy', 'main');
    expect(await shown()).toEqual({ ...copy, achievements: { ...copy.achievements, closing } });
  });

  it('happens once, so the owner can go back to the old words', async () => {
    await store({});
    await seedEmptyDatabase(database.db);
    await saveDraft('copy', 'main', older, 2);
    await publish('copy', 'main');
    expect(await seedEmptyDatabase(database.db)).toEqual([]);
    expect(await renewSeedTexts(database.db)).toEqual([]);
    expect((await shown()).projects).toEqual(before);
  });

  it('counts as done in a database that starts with the new words', async () => {
    await database.empty();
    expect(await seedEmptyDatabase(database.db)).toHaveLength(seedSize);
    await saveDraft('copy', 'main', older, 1);
    await publish('copy', 'main');
    await seedEmptyDatabase(database.db);
    expect((await shown()).projects).toEqual(before);
  });

  it('never shows what it uses to remember that', async () => {
    await renewSeedTexts(database.db);
    expect(await listEntries('copy')).toHaveLength(1);
    await database.db.delete(contentEntry).where(eq(contentEntry.slug, 'main'));
    expect(await seedEmptyDatabase(database.db)).toContainEqual({ kind: 'copy', slug: 'main' });
  });

  it('is done by one of two servers that start together', async () => {
    await store({});
    const [first, second] = await Promise.all([renewSeedTexts(database.db), renewSeedTexts(database.db)]);
    expect([...first, ...second]).toEqual([{ kind: 'copy', slug: 'main' }]);
    expect(await getEntry('copy')).toMatchObject({ version: 2 });
  });
});

describe('drafts and publishing', () => {
  it('keeps a draft away from visitors until it is published', async () => {
    const { entry, warnings } = await saveDraft('project', slug, edited, 1);
    expect(entry).toMatchObject({ version: 2, origin: 'owner', problems: null });
    expect(entry.draft?.headline).toBe(edited.headline);
    expect(entry.published?.headline).toBe(firstProject.headline);
    expect(warnings).toEqual([]);
    expect((await publishedProject(slug))?.headline).toBe(firstProject.headline);

    const { entry: published } = await publish('project', slug, 2);
    expect(published).toMatchObject({ version: 3, draft: null });
    expect((await publishedProject(slug))?.headline).toBe(edited.headline);
  });

  it('removes an unpublished project from the site and keeps its text', async () => {
    const { entry } = await unpublish('project', slug);
    expect(entry).toMatchObject({ published: null, publishedAt: null });
    expect(entry.draft?.name).toBe(firstProject.name);
    expect(await publishedProject(slug)).toBeUndefined();
    await publish('project', slug);
    expect(await publishedProject(slug)).toEqual(firstProject);
  });

  it('returns an unpublished singleton to the approved text', async () => {
    const { availability } = seedContent;
    const other = { ...availability, label: 'Something only this test says' };
    await saveDraft('availability', 'main', other, 1);
    await publish('availability', 'main');
    expect((await getPublishedContent()).availability).toEqual(other);
    const { entry } = await unpublish('availability', 'main');
    expect(entry.draft).toEqual(other);
    expect((await getPublishedContent()).availability).toEqual(availability);
  });

  it('throws a draft away, unless there is nothing to go back to', async () => {
    await saveDraft('project', slug, edited, 1);
    expect((await discardDraft('project', slug)).entry.draft).toBeNull();
    await unpublish('project', slug);
    await expect(discardDraft('project', slug)).rejects.toBeInstanceOf(InvalidContentError);
  });

  it('refuses to overwrite a newer version', async () => {
    await saveDraft('project', slug, edited, 1);
    await expect(saveDraft('project', slug, firstProject, 1)).rejects.toMatchObject({
      status: 409,
      code: 'conflict',
    });
    await expect(publish('project', slug, 1)).rejects.toBeInstanceOf(EntryConflictError);
    await expect(unpublish('project', slug, 1)).rejects.toBeInstanceOf(EntryConflictError);
    await expect(deleteEntry('project', slug, slug, 1)).rejects.toBeInstanceOf(EntryConflictError);
    expect((await getEntry('project', slug)).draft?.headline).toBe(edited.headline);
  });

  it('lets exactly one of several simultaneous saves win', async () => {
    const results = await Promise.allSettled(
      ['one', 'two', 'three'].map((headline) => saveDraft('project', slug, { ...firstProject, headline }, 1)),
    );
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect((await getEntry('project', slug)).version).toBe(2);
  });
});

describe('invalid input', () => {
  it('names the fields that are wrong and stores nothing', async () => {
    const wrong = { ...firstProject, name: '', accent: 'blue', year: undefined };
    const error = await saveDraft('project', slug, wrong, 1).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(InvalidContentError);
    expect(error).toMatchObject({ status: 422, code: 'invalid' });
    expect(Object.keys((error as InvalidContentError).fields ?? {})).toContain('name');
    expect(await getEntry('project', slug)).toMatchObject({ version: 1, draft: null });
  });

  it('does not let the address of an entry change', async () => {
    const moved = { ...firstProject, slug: 'another-address' };
    await expect(saveDraft('project', slug, moved, 1)).rejects.toMatchObject({
      fields: { slug: expect.stringContaining('cannot change') as string },
    });
  });

  it('says when there is no such entry', async () => {
    const nothing = { ...firstProject, slug: 'no-such-project' };
    await expect(getEntry('project', 'no-such-project')).rejects.toBeInstanceOf(EntryNotFoundError);
    await expect(saveDraft('project', 'no-such-project', nothing, 1)).rejects.toBeInstanceOf(
      EntryNotFoundError,
    );
    await expect(publish('project', 'no-such-project')).rejects.toMatchObject({ status: 404 });
  });

  it('shows what is wrong with a text from an older version instead of failing', async () => {
    await database.db
      .update(contentEntry)
      .set({ published: { slug, name: 'Old shape' } })
      .where(eq(contentEntry.slug, slug));
    const entry = await getEntry('project', slug);
    expect(entry.problems).not.toBeNull();
    expect(entry.published).toEqual({ slug, name: 'Old shape' });
  });
});

describe('collections', () => {
  const extra: Project = { ...firstProject, slug: 'an-extra-project', name: 'Extra' };

  it('adds an entry at the end, unpublished', async () => {
    const { entry } = await createEntry('project', extra);
    expect(entry).toMatchObject({ slug: extra.slug, published: null, origin: 'owner', version: 1 });
    expect((await listEntries('project')).at(-1)?.slug).toBe(extra.slug);
    expect(await publishedProject(extra.slug)).toBeUndefined();
    await expect(createEntry('project', extra)).rejects.toBeInstanceOf(EntryConflictError);
  });

  it('deletes only when the address is repeated, and hides the entry everywhere', async () => {
    await expect(deleteEntry('project', slug, 'something-else')).rejects.toMatchObject({
      fields: { repeatSlug: expect.any(String) as string },
    });
    await expect(deleteEntry('profile', 'main', 'main')).rejects.toBeInstanceOf(InvalidContentError);
    await deleteEntry('project', slug, slug);
    await expect(getEntry('project', slug)).rejects.toBeInstanceOf(EntryNotFoundError);
    await expect(publish('project', slug)).rejects.toBeInstanceOf(EntryNotFoundError);
    const [row] = await database.db.select().from(contentEntry).where(eq(contentEntry.slug, slug));
    expect(row?.deletedAt).toBeInstanceOf(Date);
  });

  it('really removes the text of a deleted entry, because the dashboard promises it', async () => {
    await saveDraft('project', slug, { ...firstProject, headline: 'Something private' }, 1);
    await deleteEntry('project', slug, slug);
    const rows = await database.db.select().from(contentEntry).where(eq(contentEntry.slug, slug));
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain('Something private');
    expect(JSON.stringify(rows)).not.toContain(firstProject.summary);
  });

  it('can use the address of a deleted entry again, starting unpublished', async () => {
    await deleteEntry('project', slug, slug);
    const { entry } = await createEntry('project', edited);
    expect(entry).toMatchObject({ slug, published: null, origin: 'owner', version: 3 });
    expect(entry.draft?.headline).toBe(edited.headline);
  });

  it('changes the order for visitors at once, and only with a complete list', async () => {
    const slugs = (await listEntries('project')).map((entry) => entry.slug);
    const turned = [...slugs].reverse();
    expect((await reorder('project', turned)).map((entry) => entry.slug)).toEqual(turned);
    expect((await getPublishedContent()).projects.map((project) => project.slug)).toEqual(turned);
    for (const wrong of [
      slugs.slice(1),
      [...slugs.slice(1), 'unknown'],
      [...slugs.slice(1), slugs[1] ?? ''],
    ]) {
      await expect(reorder('project', wrong)).rejects.toBeInstanceOf(EntryConflictError);
    }
    expect((await listEntries('project')).map((entry) => entry.slug)).toEqual(turned);
  });
});

describe('references between entries', () => {
  const [event] = seedContent.events as [SiteEvent];

  it('warns about a project that does not exist, and never shows the link', async () => {
    const { entry, warnings } = await saveDraft(
      'event',
      event.slug,
      { ...event, project: 'nowhere-to-go' },
      1,
    );
    expect(entry.version).toBe(2);
    expect(warnings).toMatchObject([{ path: 'project', to: 'project', target: 'nowhere-to-go' }]);
    await publish('event', event.slug);
    const shown = (await getPublishedContent()).events.find((candidate) => candidate.slug === event.slug);
    expect(shown?.project).toBeNull();
  });

  it('warns about a project visitors cannot see yet', async () => {
    await unpublish('project', secondProject.slug);
    const { warnings } = await saveDraft('event', event.slug, { ...event, project: secondProject.slug }, 1);
    expect(warnings[0]?.message).toContain('is not published');
  });

  it('lists what still points at a deleted project', async () => {
    await saveDraft('event', event.slug, { ...event, project: slug }, 1);
    const { warnings } = await deleteEntry('project', slug, slug);
    expect(warnings).toContainEqual({ kind: 'event', slug: event.slug, path: 'project' });
    const { skills } = await getPublishedContent();
    expect(skills.flatMap((cluster) => cluster.items.flatMap((item) => item.projects))).not.toContain(slug);
  });
});

describe('what visitors see when something is wrong', () => {
  const damage = (kind: ContentKind, name: string, origin: 'seed' | 'owner') =>
    database.db
      .update(contentEntry)
      .set({ origin, published: { private: 'Words nobody may log' } })
      .where(sql`${contentEntry.kind} = ${kind} and ${contentEntry.slug} = ${name}`);

  it('leaves out an edited entry that does not fit, and logs only its name', async () => {
    await damage('project', slug, 'owner');
    const { projects } = await getPublishedContent();
    expect(projects).toHaveLength(seedContent.projects.length - 1);
    const logged = vi.mocked(console.warn).mock.calls.flat().join(' ');
    expect(logged).toContain(`project "${slug}"`);
    expect(logged).not.toContain('nobody may log');
  });

  it('shows the current starting text for an untouched entry that no longer fits', async () => {
    await damage('project', slug, 'seed');
    expect(await publishedProject(slug)).toEqual(firstProject);
  });

  it('shows the approved text for a singleton that does not fit', async () => {
    await damage('profile', 'main', 'owner');
    expect((await getPublishedContent()).profile).toEqual(seedContent.profile);
  });

  it('reads once and then answers from memory until something is written', async () => {
    const select = vi.spyOn(database.db, 'select');
    await Promise.all([getPublishedContent(), getPublishedContent()]);
    await getPublishedContent();
    expect(select).toHaveBeenCalledTimes(1);
    await saveDraft('project', slug, edited, 1);
    select.mockClear();
    await getPublishedContent();
    expect(select).toHaveBeenCalledTimes(1);
  });

  it('keeps the last good copy when the database fails, and the seed when there is none', async () => {
    await saveDraft('project', slug, edited, 1);
    await publish('project', slug);
    expect((await publishedProject(slug))?.headline).toBe(edited.headline);

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 31_000);
    vi.spyOn(database.db, 'select').mockImplementation(() => {
      throw new Error('params: person@example.test');
    });
    expect((await publishedProject(slug))?.headline).toBe(edited.headline);
    vi.useRealTimers();

    database.connect();
    expect((await getPublishedContent()).projects).toEqual(seedContent.projects);
    expect(vi.mocked(console.warn).mock.calls.flat().join(' ')).not.toContain('example.test');
  });
});

it('refuses everything while storage is absent, and visitors still get the seed', async () => {
  database.disconnect();
  const attempts = [
    () => listEntries('project'),
    () => getEntry('profile'),
    () => createEntry('project', firstProject),
    () => saveDraft('project', slug, edited, 1),
    () => publish('project', slug),
    () => unpublish('project', slug),
    () => discardDraft('project', slug),
    () => reorder('project', [slug]),
    () => deleteEntry('project', slug, slug),
  ];
  for (const attempt of attempts) await expect(attempt()).rejects.toBeInstanceOf(StorageAbsentError);
  expect(await getPublishedContent()).toBe(seedContent);
});
