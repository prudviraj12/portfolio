import 'server-only';
import { z } from 'zod';
import { github, ownLeetcode, type Github, type Leetcode, type Snapshot } from '@/lib/stats';
import githubFile from './github.json';
import leetcodeFile from './leetcode.json';

/**
 * Numbers that travel with the code. They are the last thing the Coding page falls back to, and it always says from
 * when they are.
 *
 * `github.json` is written by `npm run stats:snapshot` from GitHub's official API. Do not edit it by hand.
 *
 * `leetcode.json` is for the owner, for a site without a database. LeetCode has no public interface and its terms do
 * not allow programs to read the site, so nothing fills this file by itself. Copy the numbers from your profile:
 *
 *     {
 *       "updated": "2026-12-26",
 *       "data": { "total": 0, "easy": 0, "medium": 0, "hard": 0, "streak": 0, "rating": 0 }
 *     }
 *
 * `updated` is the day on which you read them. `streak` (longest, in days), `rating`, `badges` and `calendar` may be
 * left out: the page only shows what is there. An import in the dashboard always wins over this file.
 */
const githubSnapshot = z.object({
  login: z.string(),
  updated: z.iso.datetime(),
  /** The first day of the calendar. The numbers in `days` follow it without a gap. */
  first: z.iso.date().nullable(),
  days: z.array(z.number()),
  data: github.omit({ calendar: true, earlier: true }),
});
export type GithubSnapshotFile = z.infer<typeof githubSnapshot>;

const DAY = 86_400_000;

/** One number per day instead of 365 dates. */
export function packGithub(
  login: string,
  updated: string,
  { calendar, ...data }: Github,
): GithubSnapshotFile {
  const { earlier: _, ...rest } = data;
  return {
    login,
    updated,
    first: calendar[0]?.date ?? null,
    days: calendar.map((day) => day.count),
    data: rest,
  };
}

/** Null when the file is empty, damaged or about another account. */
export function unpackGithub(file: unknown, login: string): Snapshot<Github> {
  const parsed = githubSnapshot.safeParse(file);
  if (!parsed.success || parsed.data.login.toLowerCase() !== login.toLowerCase()) return null;
  const { updated, first, days, data } = parsed.data;
  const start = first === null ? Number.NaN : Date.parse(first);
  const whole = github.safeParse({
    ...data,
    calendar: Number.isNaN(start)
      ? []
      : days.map((count, i) => ({ date: new Date(start + i * DAY).toISOString().slice(0, 10), count })),
  });
  return whole.success ? { data: whole.data, updated, origin: 'snapshot', stale: true } : null;
}

const leetcodeSnapshot = z.object({ updated: z.iso.date(), data: ownLeetcode });

/** The owner entered these, so they count as an import. Null while the file is empty or does not add up. */
export function unpackLeetcode(file: unknown): Snapshot<Leetcode> {
  const parsed = leetcodeSnapshot.safeParse(file);
  if (!parsed.success) return null;
  const { updated, data } = parsed.data;
  return { data, updated: `${updated}T00:00:00.000Z`, origin: 'import', stale: false };
}

export const snapshotOfGithub = (login: string): Snapshot<Github> => unpackGithub(githubFile, login);
export const snapshotOfLeetcode = (): Snapshot<Leetcode> => unpackLeetcode(leetcodeFile);
