// @vitest-environment node
import '../../helpers/setup-node';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import OverviewPage from '@/app/admin/page';
import { getOverview, type OverviewFact } from '@/features/admin/shell/overview';
import { OverviewFacts } from '@/features/admin/shell/OverviewFacts';
import { deleteEntry, listEntries, publish, saveDraft, unpublish } from '@/server/content/repository';
import { seedMissing } from '@/server/content/seed';
import { configureAuth, signIn, signInStranger } from '../../helpers/auth';
import { createTestDatabase, type TestDatabase } from '../../helpers/db';

const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock('next/headers', () => ({
  headers: async () => request.headers,
  draftMode: async () => ({ isEnabled: false }),
}));

let database: TestDatabase;
beforeAll(async () => {
  database = await createTestDatabase();
});
afterAll(() => database.close());

beforeEach(async () => {
  database.connect();
  await database.empty();
  await seedMissing(database.db);
});
afterEach(() => vi.restoreAllMocks());

async function factAbout(id: string): Promise<OverviewFact> {
  const facts = await getOverview();
  const fact = facts.find((candidate) => candidate.id === id);
  if (!fact) throw new Error(`Nothing about ${id}`);
  return fact;
}

describe('getOverview', () => {
  it('says that everything is published right after the start', async () => {
    expect(await factAbout('drafts')).toMatchObject({ state: 'good', links: [] });
    expect(await factAbout('storage')).toMatchObject({
      state: 'good',
      summary: 'The local database (PGlite) is working.',
    });
  });

  it('lists every entry with text that visitors do not see, with a link and its state', async () => {
    const [project] = await listEntries('project');
    const [event] = await listEntries('event');
    const [profile] = await listEntries('profile');
    if (!project?.published || !event || !profile) throw new Error('The seed is incomplete');
    await saveDraft('project', project.slug, { ...project.published, name: 'A newer name' }, project.version);
    await unpublish('event', event.slug);
    await unpublish('profile', 'main');

    const drafts = await factAbout('drafts');
    expect(drafts.state).toBe('waiting');
    expect(drafts.summary).toBe('3 entries have text that visitors do not see yet.');
    expect(drafts.links).toHaveLength(3);
    expect(drafts.links).toEqual(
      expect.arrayContaining([
        {
          href: `/admin/content/project/${project.slug}`,
          label: 'A newer name',
          detail: 'Project',
          status: 'changed',
        },
        {
          href: `/admin/content/event/${event.slug}`,
          label: event.published?.title,
          detail: 'Event',
          status: 'draft',
        },
        { href: '/admin/content/profile/main', label: 'About me', status: 'unpublished' },
      ]),
    );

    await publish('project', project.slug);
    await publish('event', event.slug);
    expect((await factAbout('drafts')).summary).toBe('1 entry has text that visitors do not see yet.');
  });

  it('counts events without a certificate until one is attached, published or not', async () => {
    const events = await listEntries('event');
    const [first, ...others] = events;
    if (!first?.published || others.length === 0) throw new Error('The seed is incomplete');
    expect(await factAbout('certificates')).toMatchObject({
      state: 'waiting',
      summary: `${events.length} events have no certificate yet.`,
    });

    const certificates = [{ assetId: crypto.randomUUID(), alt: 'An invented certificate' }];
    await saveDraft('event', first.slug, { ...first.published, certificates }, first.version);
    const { links } = await factAbout('certificates');
    expect(links.map((link) => link.href)).toEqual(others.map(({ slug }) => `/admin/content/event/${slug}`));

    for (const { slug } of others) await deleteEntry('event', slug, slug);
    expect(await factAbout('certificates')).toMatchObject({
      state: 'good',
      summary: 'Every event has a certificate.',
    });
    await deleteEntry('event', first.slug, first.slug);
    expect((await factAbout('certificates')).summary).toBe('There are no events.');
  });

  it('puts what needs attention first', async () => {
    const order = { broken: 0, waiting: 1, good: 2 };
    const states = (await getOverview()).map((fact) => order[fact.state]);
    expect(states).toEqual([...states].sort());
    expect(new Set(states).size).toBeGreaterThan(1);
  });

  it('names an entry whose stored text is too old to have a name by its address', async () => {
    const { contentEntry } = await import('@/server/db/schema');
    await database.db
      .insert(contentEntry)
      .values({ kind: 'project', slug: 'from-long-ago', draft: { old: true } });
    const { links } = await factAbout('drafts');
    expect(links).toEqual([
      {
        href: '/admin/content/project/from-long-ago',
        label: 'from-long-ago',
        detail: 'Project',
        status: 'draft',
      },
    ]);
  });

  it('says plainly that storage is missing instead of failing', async () => {
    database.disconnect();
    const facts = await getOverview();
    expect(facts.map((fact) => fact.state)).toEqual(['broken', 'broken', 'broken']);
    expect(facts.find((fact) => fact.id === 'storage')?.summary).toBe(
      'The local database (PGlite) is not available. This test has no database.',
    );
    expect(facts.find((fact) => fact.id === 'drafts')?.summary).toBe(
      'Storage is not available, so nothing was read or saved.',
    );
  });

  it('keeps the other facts when one cannot be read, and logs no details', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(database.db, 'select').mockImplementation(() => {
      throw new TypeError('select somebody@example.test');
    });
    const facts = await getOverview();
    expect(facts.find((fact) => fact.id === 'drafts')).toMatchObject({
      state: 'broken',
      summary: 'This could not be read. Reload the page to try again.',
    });
    expect(facts.find((fact) => fact.id === 'storage')?.state).toBe('good');
    expect(log).toHaveBeenCalled();
    expect(log.mock.calls.flat().join(' ')).not.toContain('somebody');
  });
});

describe('the overview page', () => {
  const open = async (cookie: string | null): Promise<string> => {
    request.headers = new Headers(cookie === null ? {} : { cookie });
    return renderToStaticMarkup(await OverviewPage());
  };

  beforeEach(() => configureAuth());

  it('shows the facts to the owner', async () => {
    const html = await open(await signIn(database.db));
    expect(html).toContain('<h1');
    expect(html).toContain('One thing needs your attention.');
    expect(html).toContain('The local database (PGlite) is working.');
  });

  it('sends everybody else to the sign-in page', async () => {
    const toSignIn = { digest: expect.stringContaining('/admin/sign-in') };
    await expect(open(null)).rejects.toMatchObject(toSignIn);
    await expect(open(await signInStranger(database.db))).rejects.toMatchObject(toSignIn);
  });

  it('stays closed when signing in is not configured, even with a valid cookie', async () => {
    const cookie = await signIn(database.db);
    vi.stubEnv('OWNER_EMAILS', '');
    await expect(open(cookie)).rejects.toMatchObject({ digest: expect.stringContaining('/admin/sign-in') });
  });
});

describe('OverviewFacts', () => {
  it('gives every fact a heading, its sentence and links that say where they lead', () => {
    const html = renderToStaticMarkup(
      <OverviewFacts
        facts={[
          {
            id: 'drafts',
            title: 'Drafts',
            state: 'waiting',
            summary: '1 entry has text that visitors do not see yet.',
            links: [
              {
                href: '/admin/content/event/codex-2',
                label: 'CODEX 2.0',
                detail: 'Event',
                status: 'changed',
              },
            ],
          },
          { id: 'storage', title: 'Storage', state: 'good', summary: 'PostgreSQL is working.', links: [] },
        ]}
      />,
    );
    const words = html
      .replace(/<svg.*?<\/svg>/g, '')
      .replace(/<[^>]+>/g, '|')
      .replace(/\|+/g, '|');
    expect(words).toBe(
      '|Drafts|1 entry has text that visitors do not see yet.|CODEX 2.0|Event|Unpublished changes|Storage|PostgreSQL is working.|',
    );
    expect(html).toContain('href="/admin/content/event/codex-2"');
    expect(html.match(/<h2/g)).toHaveLength(2);
  });
});
