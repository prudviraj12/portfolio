import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { seedContent } from '@/content/seed';
import type { Project } from '@/content/schema';
import { getContent, getProject } from '@/server/content';
import { publish, saveDraft, unpublish } from '@/server/content/repository';
import { seedMissing } from '@/server/content/seed';
import { storageHolder } from '@/server/db/holder';
import { configureAuth, expireSessions, signIn, signInStranger } from '../../helpers/auth';
import { createTestDatabase, forgetPublishedContent, type TestDatabase } from '../../helpers/db';

/** What Next.js knows about the current request. Null stands for code that runs outside of one. */
const request = vi.hoisted(() => ({
  current: { headers: new Headers(), draft: false } as { headers: Headers; draft: boolean } | null,
}));

vi.mock('next/headers', () => {
  const inRequest = () => {
    if (request.current === null) throw new Error('called outside a request scope');
    return request.current;
  };
  return {
    draftMode: async () => ({ isEnabled: inRequest().draft }),
    headers: async () => inRequest().headers,
  };
});

const visit = ({ draft = false, cookie }: { draft?: boolean; cookie?: string } = {}) => {
  request.current = { draft, headers: new Headers(cookie === undefined ? {} : { cookie }) };
};

const [project] = seedContent.projects as [Project];
const slug = project.slug;
const edited: Project = { ...project, headline: 'A headline only this test uses' };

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
  configureAuth();
  visit();
});

describe('getContent', () => {
  it('shows a change only after it was published', async () => {
    await saveDraft('project', slug, edited, 1);
    expect((await getProject(slug))?.project.headline).toBe(project.headline);
    await publish('project', slug);
    expect((await getProject(slug))?.project.headline).toBe(edited.headline);
    await unpublish('project', slug);
    expect(await getProject(slug)).toBeNull();
  });

  it('returns the place of a project in the list', async () => {
    const [, second] = seedContent.projects;
    const found = await getProject(second?.slug ?? '');
    expect(found).toMatchObject({ index: 1, project: { slug: second?.slug } });
    expect(found?.projects).toHaveLength(seedContent.projects.length);
    expect(await getProject('no-such-project')).toBeNull();
  });

  it('matches the approved seed as long as nobody edits anything', async () => {
    const { skills, ...rest } = await getContent();
    const { skills: seedSkills, ...seedRest } = seedContent;
    expect(rest).toEqual(seedRest);
    expect(skills.map((cluster) => cluster.items.map((item) => item.name))).toEqual(
      seedSkills.map((cluster) => cluster.items.map((item) => item.name)),
    );
  });

  it('works outside a request', async () => {
    request.current = null;
    expect((await getContent()).profile).toEqual(seedContent.profile);
  });
});

describe('a preview', () => {
  const previewed = async () => (await getProject(slug))?.project.headline;

  beforeEach(async () => {
    await saveDraft('project', slug, edited, 1);
  });

  it('shows drafts to the owner in Draft Mode, and to nobody else', async () => {
    const cookie = await signIn(database.db);
    visit({ draft: true, cookie });
    expect(await previewed()).toBe(edited.headline);
    visit({ draft: false, cookie });
    expect(await previewed()).toBe(project.headline);
    visit({ draft: true });
    expect(await previewed()).toBe(project.headline);
    visit({ draft: true, cookie: await signInStranger(database.db) });
    expect(await previewed()).toBe(project.headline);
  });

  it('ends with the session', async () => {
    const cookie = await signIn(database.db);
    await expireSessions(database.db);
    visit({ draft: true, cookie });
    expect(await previewed()).toBe(project.headline);
  });

  it('never ends up in what other visitors get', async () => {
    const cookie = await signIn(database.db);
    visit({ draft: true, cookie });
    await getContent();
    visit();
    expect(await previewed()).toBe(project.headline);
  });

  it('includes projects that are not published', async () => {
    const cookie = await signIn(database.db);
    await unpublish('project', slug);
    visit({ draft: true, cookie });
    expect(await previewed()).toBe(edited.headline);
    visit();
    expect(await previewed()).toBeUndefined();
  });
});

describe('without a working database', () => {
  it('shows the seed when storage is absent', async () => {
    database.disconnect();
    expect(await getContent()).toBe(seedContent);
    expect((await getProject(slug))?.project).toBe(project);
  });

  it('shows the seed when every query fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(database.db, 'select').mockImplementation(() => {
      throw new Error('gone');
    });
    expect(await getContent()).toBe(seedContent);
    visit({ draft: true, cookie: 'portfolio.session_token=anything' });
    expect(await getContent()).toBe(seedContent);
  });

  it('shows the seed when opening it blows up', async () => {
    const attempt = Promise.reject(new Error('cannot open'));
    storageHolder().slot = { state: 'opening', attempt, failedBefore: null };
    forgetPublishedContent();
    expect(await getContent()).toBe(seedContent);
  });
});
