import { z } from 'zod';

const count = z.int().nonnegative().max(2147483647);
const calendar = z
  .array(z.object({ date: z.iso.date(), count }))
  .max(366)
  .refine(
    (days) => days.every((d, i) => !i || Date.parse(d.date) - Date.parse(days[i - 1]!.date) === 86400000),
    'Use consecutive dates, oldest first',
  );
/** What one day in the calendar counts. Contributions need a token, public commits do not. */
const counts = z.enum(['contributions', 'commits']);

export const github = z.object({
  repositories: count,
  followers: count,
  stars: count,
  languages: z.record(z.string().max(50), count),
  calendar,
  counts: counts.optional(),
  commits: count.optional(),
  /** The last calendar that is known, kept with its own date when GitHub sent everything but the calendar. */
  earlier: z
    .object({ calendar: calendar.min(1), counts, commits: count.optional(), updated: z.iso.datetime() })
    .optional(),
});
export const leetcode = z.object({
  total: count,
  easy: count,
  medium: count,
  hard: count,
  calendar: calendar.optional(),
  streak: count.optional(),
  rating: z.number().nonnegative().optional(),
  badges: z.array(z.string().max(100)).max(200).optional(),
});

const DAY = 86_400_000;
/** The day on which the owner read the numbers. A day of grace, because it is already tomorrow further east. */
const readOn = z.iso
  .date()
  .refine((date) => Date.parse(date) < Date.now() + DAY, 'This day has not happened yet');

/** Numbers a person typed. Only here the parts have to add up, so that a typing mistake is noticed. */
export const ownLeetcode = leetcode.refine(
  ({ total, easy, medium, hard }) => easy + medium + hard === total,
  'Easy, medium and hard have to add up to the total',
);
export const statsImport = z.discriminatedUnion('source', [
  z.object({ source: z.literal('github'), data: github, updated: readOn.optional() }),
  z.object({ source: z.literal('leetcode'), data: ownLeetcode, updated: readOn.optional() }),
]);
/** Takes an import back, so that a source shows what it showed before. */
export const statsRemoval = z.object({ source: z.enum(['github', 'leetcode']) });

export type Github = z.infer<typeof github>;
export type Leetcode = z.infer<typeof leetcode>;
export type Day = z.infer<typeof calendar>[number];

/** `api` was read from GitHub, `import` was entered by the owner, `snapshot` came with this version of the site. */
export type Origin = 'api' | 'import' | 'snapshot';
export type Snapshot<T> = {
  data: T;
  /** When the numbers were true, not when they were sent. */
  updated: string;
  origin: Origin;
  /** A saved copy, because the source did not answer the last time it was asked. */
  stale: boolean;
} | null;
export type Stats = {
  /** When this answer was put together. */
  at?: string;
  github: Snapshot<Github>;
  leetcode: Snapshot<Leetcode>;
};
