/** Rules of the print desk in the demonstration. No React in here, so every rule can be tested on its own. */

export type Ink = 'mono' | 'colour';
export type Status = 'pending' | 'printing' | 'completed' | 'collected' | 'cancelled';

export interface SampleDocument {
  id: 'record' | 'poster' | 'notes';
  name: string;
  pages: number;
  /** Describes the first page, which is the one that is shown. */
  alt: string;
}

export const DOCUMENTS: readonly SampleDocument[] = [
  {
    id: 'record',
    name: 'Lab record',
    pages: 6,
    alt: 'A lab record page about the period of a pendulum, with a drawing, a table of readings and a curve.',
  },
  {
    id: 'poster',
    name: 'Club poster',
    pages: 1,
    alt: 'A poster for a five-a-side football match on Friday, with a very large ball.',
  },
  {
    id: 'notes',
    name: 'Lecture notes',
    pages: 12,
    alt: 'Lecture notes with a tree of six numbered nodes and three ways to walk through it.',
  },
];

export type Rates = Readonly<Record<Ink, number>>;
export interface Desk {
  id: 'library' | 'block';
  name: string;
  rates: Rates;
}
/** Invented rates in rupees per page. Every desk sets its own. */
export const DESKS: readonly Desk[] = [
  { id: 'library', name: 'Library desk', rates: { mono: 1, colour: 5 } },
  { id: 'block', name: 'Block C desk', rates: { mono: 2, colour: 8 } },
];

export const MAX_COPIES = 100;
/** Whatever was typed becomes a whole number of copies that the desk accepts. */
export const copiesFrom = (value: number): number =>
  Number.isFinite(value) ? Math.min(MAX_COPIES, Math.max(1, Math.round(value))) : 1;

export interface Quote {
  pages: number;
  copies: number;
  rate: number;
  total: number;
}
/** The page count belongs to the document. Nobody can type it. */
export function quote(document: SampleDocument, copies: number, rate: number): Quote {
  const count = copiesFrom(copies);
  return { pages: document.pages, copies: count, rate, total: document.pages * count * rate };
}

export interface Order extends Quote {
  token: string;
  document: SampleDocument['id'];
  desk: Desk['id'];
  ink: Ink;
  status: Status;
}

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** The same pattern as the real app: day and six characters that are easy to read aloud. */
export function tokenFor(day: string, random: () => number): string {
  const tail = Array.from({ length: 6 }, () => LETTERS[Math.floor(random() * LETTERS.length)]).join('');
  return `XR-${day.replaceAll('-', '')}-${tail}`;
}

/** An order keeps the rate it was placed at, whatever the desk charges later. */
export function placeOrder(
  choice: { document: SampleDocument; desk: Desk; ink: Ink; copies: number },
  token: string,
): Order {
  return {
    ...quote(choice.document, choice.copies, choice.desk.rates[choice.ink]),
    token,
    document: choice.document.id,
    desk: choice.desk.id,
    ink: choice.ink,
    status: 'pending',
  };
}

const NEXT: Partial<Record<Status, Status>> = {
  pending: 'printing',
  printing: 'completed',
  completed: 'collected',
};
export function advance(order: Order): Order {
  const status = NEXT[order.status];
  return status ? { ...order, status } : order;
}

export const canCancel = (order: Order): boolean => order.status === 'pending';
/** Refused as soon as printing has started. */
export const cancel = (order: Order): Order => (canCancel(order) ? { ...order, status: 'cancelled' } : order);

/** The student cancels and the desk starts printing in the same second. Whoever is first changes the order. */
export function race(order: Order, first: 'student' | 'desk'): Order {
  const steps = [cancel, (current: Order) => (current.status === 'pending' ? advance(current) : current)];
  if (first === 'desk') steps.reverse();
  return steps.reduce((current, step) => step(current), order);
}
