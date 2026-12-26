import { create } from 'zustand';
import type { Day } from '@/lib/stats';

export interface CityState {
  days: readonly Day[];
  selected: number;
  /** The day under the pointer, in the city or in the calendar. Null when there is none. */
  hovered: number | null;
  /** Turn of the whole city, radians. */
  angle: number;
}
export const REST_ANGLE = -0.42;
export const city = create<CityState>(() => ({ days: [], angle: REST_ANGLE, selected: 0, hovered: null }));

/** What the scene and the page know of each other outside of React. */
export const plan: {
  /** Set by the scene: which building stands at this place of the window. */
  pick: ((x: number, y: number) => number | null) | null;
  /** Set by the page: the label that the scene hangs over the building it speaks of. */
  tag: HTMLElement | null;
} = { pick: null, tag: null };

/** Activity between 0 and 1. The root keeps quiet days visible beside very busy ones. */
export const level = (count: number, max: number): number => Math.sqrt(count / Math.max(max, 1));

export interface Plot {
  /** District in a grid of four by three, and the plot inside it. */
  x: number;
  z: number;
  month: number;
}
const COLUMNS = 4;
/** A street is as wide as this many plots. */
const STREET = 2.2;
const WIDE = 6;
const DEEP = 7;

/**
 * Every month is a district, every day a plot in it: weeks go from left to right, weekdays from back to front.
 * The oldest month stands at the back on the left, the newest at the front on the right.
 */
export function layOut(days: readonly Day[]): {
  plots: Plot[];
  months: { x: number; z: number; date: string }[];
} {
  const months: { x: number; z: number; date: string }[] = [];
  const plots: Plot[] = [];
  /* A year that starts in the middle of a month touches thirteen of them. The first one joins the next. */
  const names = [...new Set(days.map((day) => day.date.slice(0, 7)))].slice(-12);
  const rows = Math.max(1, Math.ceil(names.length / COLUMNS));
  for (const day of days) {
    const name = day.date.slice(0, 7);
    const month = Math.max(0, names.indexOf(name));
    const first = new Date(`${name}-01T00:00:00Z`).getUTCDay();
    const slot = first + Number(day.date.slice(8)) - 1;
    const left = (month % COLUMNS) * (WIDE + STREET) - ((COLUMNS - 1) * (WIDE + STREET) + WIDE - 1) / 2;
    const back =
      Math.floor(month / COLUMNS) * (DEEP + STREET) - ((rows - 1) * (DEEP + STREET) + DEEP - 1) / 2;
    const early = !names.includes(name);
    plots.push({
      /* Days before the first full month stand in front of it, on the old side of town. */
      x: left + (early ? -STREET : Math.floor(slot / 7)),
      z: back + (slot % 7),
      month,
    });
    months[month] ??= { x: left + (WIDE - 1) / 2, z: back + DEEP - 0.1, date: `${names[month]}-01` };
  }
  return { plots, months };
}

/** Half the width of the widest building, so that a ray meets what can be seen. */
const HALF = 0.42;

/**
 * The first building on a line of sight, all in the measure of the plots. Buildings stand on y = 0. Quiet days are
 * flat and easy to miss, so they are a little higher for the pointer than for the eye.
 */
export function firstHit(
  from: readonly [number, number, number],
  along: readonly [number, number, number],
  plots: readonly Plot[],
  heights: readonly number[],
): number | null {
  let best: number | null = null;
  let nearest = Infinity;
  for (let i = 0; i < plots.length; i++) {
    const { x, z } = plots[i]!;
    const low = [x - HALF, 0, z - HALF];
    const high = [x + HALF, Math.max(heights[i]!, 0.3), z + HALF];
    let enter = 0;
    let leave = nearest;
    for (let axis = 0; axis < 3; axis++) {
      const step = 1 / (along[axis]! || 1e-9);
      const a = (low[axis]! - from[axis]!) * step;
      const b = (high[axis]! - from[axis]!) * step;
      enter = Math.max(enter, Math.min(a, b));
      leave = Math.min(leave, Math.max(a, b));
    }
    if (enter < leave) [best, nearest] = [i, enter];
  }
  return best;
}

export interface Week {
  /** First and last day that belong to the calendar. */
  from: string;
  to: string;
  count: number;
}
/** Column of the calendar in which a day stands. Weeks begin on Sunday. */
export const columnOf = (days: readonly Day[], index: number): number =>
  Math.floor((index + new Date(`${days[0]!.date}T00:00:00Z`).getUTCDay()) / 7);

/** Totals for every column of the calendar. */
export function weeksOf(days: readonly Day[]): Week[] {
  const weeks: Week[] = [];
  days.forEach(({ date, count }, i) => {
    const week = (weeks[columnOf(days, i)] ??= { from: date, to: date, count: 0 });
    week.to = date;
    week.count += count;
  });
  return weeks;
}

/** Totals per calendar month, oldest first, for the table that says the same in words. */
export function monthsOf(days: readonly Day[]): { month: string; count: number }[] {
  const months = new Map<string, number>();
  for (const { date, count } of days)
    months.set(date.slice(0, 7), (months.get(date.slice(0, 7)) ?? 0) + count);
  return [...months].map(([key, count]) => ({
    month: `${MONTHS[Number(key.slice(5)) - 1]} ${key.slice(0, 4)}`,
    count,
  }));
}

/** The latest of the busiest days, or null in a year without any activity. */
export function busiestDay(days: readonly Day[]): number | null {
  let best: number | null = null;
  days.forEach(({ count }, i) => {
    if (count && count >= (best === null ? 1 : days[best]!.count)) best = i;
  });
  return best;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
/** "26 December". The weekday and the year stand elsewhere. */
export const shortDate = (date: string): string =>
  `${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
/** Written out here because server and browser may format dates differently. */
export function longDate(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  return `${WEEKDAYS[day.getUTCDay()]}, ${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]} ${day.getUTCFullYear()}`;
}

export const amount = (count: number, unit: string): string =>
  count ? `${count} ${count === 1 ? unit : `${unit}s`}` : `No ${unit}s`;

/** The day to begin with: the last one on which something happened. */
export function lastActive(days: readonly Day[]): number {
  for (let i = days.length - 1; i >= 0; i--) if (days[i]!.count) return i;
  return Math.max(0, days.length - 1);
}
