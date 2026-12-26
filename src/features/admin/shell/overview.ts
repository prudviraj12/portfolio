import 'server-only';
import { unstable_rethrow } from 'next/navigation';
import { CONTENT_SCHEMAS, isSingleton, type CollectionKind, type ContentKind } from '@/content/schema';
import { listEntries, type Entry } from '@/server/content/repository';
import { storageStatus, type StorageStatus } from '@/server/db';
import { AppError } from '@/server/http';
import { plural } from '../ui/format';
import { publishState, type PublishState } from '../ui/StatusBadge';
import { currentEntry } from './places';

/**
 * What the owner sees first: whether something is waiting, and whether the parts behind the site work.
 *
 * To add a fact, write a function that returns an `Answer` and add it to `QUESTIONS`. Each question is answered
 * on its own, so one that fails never hides the others.
 */

/** `good`: nothing to do. `waiting`: something only the owner can do. `broken`: a part does not work. */
export type FactState = 'good' | 'waiting' | 'broken';

export interface OverviewLink {
  href: string;
  label: string;
  /** What kind of thing it is, when the label alone does not say so. */
  detail?: string | undefined;
  status?: PublishState;
}

export interface OverviewFact {
  id: string;
  /** What it is about, for example "Storage". */
  title: string;
  state: FactState;
  /** The answer in one sentence. It says in words what the sign next to it shows. */
  summary: string;
  /** Where to deal with it. */
  links: readonly OverviewLink[];
}

type Answer = Pick<OverviewFact, 'state' | 'summary'> & { links?: readonly OverviewLink[] };

interface Question {
  id: string;
  title: string;
  answer: () => Promise<Answer>;
}

const KINDS = Object.keys(CONTENT_SCHEMAS) as ContentKind[];
const KIND_WORDS: Record<CollectionKind, string> = {
  project: 'Project',
  'skill-cluster': 'Skill group',
  event: 'Event',
};
const DRIVER_WORDS: Record<StorageStatus['driver'], string> = {
  pglite: 'The local database (PGlite)',
  postgresql: 'PostgreSQL',
};

function linkTo({ kind, slug, draft, published }: Entry): OverviewLink {
  const href = `/admin/content/${kind}/${slug}`;
  if (isSingleton(kind)) return { href, label: currentEntry(href)?.label ?? kind };
  const text: object = draft ?? published ?? {};
  const name = 'name' in text ? text.name : 'title' in text ? text.title : null;
  /* Text stored by an older version may lack its name. Then the address stands in for it. */
  return { href, label: typeof name === 'string' && name ? name : slug };
}

async function aboutDrafts(): Promise<Answer> {
  const entries = (await Promise.all(KINDS.map((kind) => listEntries(kind)))).flat();
  const drafts = entries.filter((entry) => entry.draft !== null);
  if (drafts.length === 0) return { state: 'good', summary: 'Everything you saved is published.' };
  return {
    state: 'waiting',
    summary: `${plural(drafts.length, 'entry has', 'entries have')} text that visitors do not see yet.`,
    links: drafts.map((entry) => ({
      ...linkTo(entry),
      detail: isSingleton(entry.kind) ? undefined : KIND_WORDS[entry.kind],
      status: publishState(entry, { singleton: isSingleton(entry.kind) }),
    })),
  };
}

const hasCertificate = ({ draft, published }: Entry<'event'>): boolean =>
  ((draft ?? published)?.certificates ?? []).length > 0;

async function aboutCertificates(): Promise<Answer> {
  const events = await listEntries('event');
  if (events.length === 0) return { state: 'good', summary: 'There are no events.' };
  const without = events.filter((event) => !hasCertificate(event));
  if (without.length === 0) return { state: 'good', summary: 'Every event has a certificate.' };
  return {
    state: 'waiting',
    summary: `${plural(without.length, 'event has', 'events have')} no certificate yet.`,
    links: without.map(linkTo),
  };
}

async function aboutStorage(): Promise<Answer> {
  const { available, driver, reason } = await storageStatus();
  const database = DRIVER_WORDS[driver];
  if (available) return { state: 'good', summary: `${database} is working.` };
  return { state: 'broken', summary: `${database} is not available. ${reason ?? ''}`.trim() };
}

/** In the order they are shown, apart from the rule that whatever needs attention comes first. */
const QUESTIONS: readonly Question[] = [
  { id: 'drafts', title: 'Drafts', answer: aboutDrafts },
  { id: 'certificates', title: 'Certificates', answer: aboutCertificates },
  { id: 'storage', title: 'Storage', answer: aboutStorage },
];

async function ask({ id, title, answer }: Question): Promise<OverviewFact> {
  try {
    return { id, title, links: [], ...(await answer()) };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof AppError) return { id, title, state: 'broken', summary: error.message, links: [] };
    /* The kind of error only. Messages can quote a query with somebody's address in it. */
    console.error(`[overview] "${id}" failed: ${error instanceof Error ? error.name : 'unknown error'}`);
    const summary = 'This could not be read. Reload the page to try again.';
    return { id, title, state: 'broken', summary, links: [] };
  }
}

const URGENCY: Record<FactState, number> = { broken: 0, waiting: 1, good: 2 };

/** Call it only after `requireOwnerPage()`. Never fails: what cannot be read says so in its own place. */
export async function getOverview(): Promise<OverviewFact[]> {
  const facts = await Promise.all(QUESTIONS.map(ask));
  return facts.sort((a, b) => URGENCY[a.state] - URGENCY[b.state]);
}
