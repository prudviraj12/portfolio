import { create } from 'zustand';
import type { Day } from '@/lib/stats';

export interface CityState {
  days: readonly Day[];
  selected: number;
  /** Turn of the whole city, radians. */
  angle: number;
}
export const city = create<CityState>(() => ({ days: [], angle: -0.42, selected: 0 }));

/** Set by the scene: which building stands at this place of the window. */
export const plan: { pick: ((x: number, y: number) => number | null) | null } = { pick: null };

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
/** Written out here because server and browser may format dates differently. */
export function longDate(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  return `${WEEKDAYS[day.getUTCDay()]}, ${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]} ${day.getUTCFullYear()}`;
}
