import { z } from 'zod';
const count = z.int().nonnegative().max(2147483647);
const calendar = z
  .array(z.object({ date: z.iso.date(), count }))
  .max(366)
  .refine(
    (days) => days.every((d, i) => !i || Date.parse(d.date) - Date.parse(days[i - 1]!.date) === 86400000),
    'Use consecutive dates, oldest first',
  );
export const github = z.object({
  repositories: count,
  followers: count,
  stars: count,
  languages: z.record(z.string().max(50), count),
  calendar,
  /** What one day in the calendar counts. Contributions need a token, public commits do not. */
  counts: z.enum(['contributions', 'commits']).optional(),
  commits: count.optional(),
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
export const statsImport = z.discriminatedUnion('source', [
  z.object({ source: z.literal('github'), data: github }),
  z.object({ source: z.literal('leetcode'), data: leetcode }),
]);
export type Day = z.infer<typeof calendar>[number];
export type Snapshot<T> = { data: T; updated: string; origin: string; stale: boolean } | null;
export type Stats = {
  github: Snapshot<z.infer<typeof github>>;
  leetcode: Snapshot<z.infer<typeof leetcode>>;
};
