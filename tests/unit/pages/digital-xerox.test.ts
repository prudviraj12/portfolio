import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  advance,
  cancel,
  canCancel,
  copiesFrom,
  DESKS,
  DOCUMENTS,
  placeOrder,
  quote,
  race,
  tokenFor,
  type Order,
} from '@/features/projects/digital-xerox/order';

const [library, block] = DESKS as [(typeof DESKS)[0], (typeof DESKS)[0]];
const notes = DOCUMENTS.find((document) => document.id === 'notes')!;
const order = (): Order =>
  placeOrder({ document: notes, desk: library, ink: 'mono', copies: 3 }, 'XR-20260101-AAAAAA');

describe('price', () => {
  it('is pages times copies times the rate of the desk', () => {
    expect(quote(notes, 3, library.rates.mono)).toEqual({ pages: 12, copies: 3, rate: 1, total: 36 });
    expect(quote(notes, 3, block.rates.colour).total).toBe(288);
  });
  it.each([
    [0, 1],
    [-4, 1],
    [Number.NaN, 1],
    [2.6, 3],
    [5000, 100],
  ])('turns %d copies into %d', (typed, copies) => expect(copiesFrom(typed)).toBe(copies));
});

describe('an order', () => {
  it('gets a token with the day and six readable characters', () => {
    expect(tokenFor('2026-12-26', () => 0)).toBe('XR-20261226-AAAAAA');
    expect(tokenFor('2026-12-26', () => 0.9999)).toMatch(/^XR-20261226-[A-Z2-9]{6}$/);
  });
  it('keeps its rate when the desk raises its prices', () => {
    const before = order();
    const dearer = { ...library, rates: { mono: 9, colour: 20 } };
    expect(placeOrder({ document: notes, desk: dearer, ink: 'mono', copies: 3 }, 'x').total).toBe(324);
    expect(advance(before)).toMatchObject({ rate: 1, total: 36 });
  });
  it('goes from pending to collected and stops there', () => {
    const seen = [order()];
    while (advance(seen.at(-1)!) !== seen.at(-1)) seen.push(advance(seen.at(-1)!));
    expect(seen.map((step) => step.status)).toEqual(['pending', 'printing', 'completed', 'collected']);
  });
  it('can be cancelled only while it is pending', () => {
    expect(cancel(order()).status).toBe('cancelled');
    const printing = advance(order());
    expect(canCancel(printing)).toBe(false);
    expect(cancel(printing)).toBe(printing);
    expect(advance(cancel(order())).status).toBe('cancelled');
  });
  it('lets exactly one of two people win', () => {
    expect(race(order(), 'student').status).toBe('cancelled');
    expect(race(order(), 'desk').status).toBe('printing');
  });
});

it('has every sample page in ink and as a photocopy', () => {
  for (const { id } of DOCUMENTS)
    for (const ink of ['mono', 'colour'])
      expect(existsSync(`public/media/digital-xerox/${id}-${ink}.webp`)).toBe(true);
});
