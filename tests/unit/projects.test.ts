import { describe, expect, it } from 'vitest';
import { assess, PATIENTS, orderQueue, pressureContradicts } from '@/features/projects/opd-triage/simulation';
import { samples as pictures } from '@/features/projects/digital-xerox/queue';
import { SAMPLE_PHOTOS, photoSource } from '@/features/projects/gallery-organizer/photos';
import { recall } from '@/features/projects/freelens-ai/memory';
import { advance, check } from '@/features/projects/ledgerly/claims';
import { report, severity } from '@/features/projects/coaltrack-ai/risk';
import { move, price } from '@/features/projects/digital-xerox/queue';
import { existsSync } from 'node:fs';

describe('Project simulations', () => {
  it('uses the model, abstains or flags a rule on the three fixed OPD cases', () => {
    expect(PATIENTS.map(assess).map((a) => a.by)).toEqual(['model', 'abstained', 'rules']);
    expect(pressureContradicts(PATIENTS[1]!.vitals.pressure)).toBe(true);
    expect(assess(PATIENTS[2]!).level).toBe(2);
  });
  it('keeps arrival order within the same reviewed level', () => {
    const entries = PATIENTS.map((p, i) => ({
      patient: p.id,
      department: 'ENT',
      reason: null,
      level: i === 2 ? (2 as const) : (4 as const),
    })).reverse();
    expect(orderQueue(entries).map((e) => e.patient)).toEqual(['suresh', 'asha', 'imran']);
    expect(entries[1]!.patient).toBe('imran');
  });
  it('ships the ten study and memory examples in both sizes', () => {
    expect(SAMPLE_PHOTOS.filter((p) => p.kind === 'study')).toHaveLength(5);
    expect(SAMPLE_PHOTOS.filter((p) => p.kind === 'memory')).toHaveLength(5);
    for (const { id } of SAMPLE_PHOTOS)
      for (const small of [true, false]) expect(existsSync('public' + photoSource(id, small))).toBe(true);
  });
  it('only cites retained facts from the selected workspace', () => {
    expect(recall(0, 2, false).ids).toEqual([]);
    expect(recall(0, 2, true).answer).toContain('editor');
    expect(recall(1, 2, true).answer).not.toContain('editor');
    expect(recall(1, 0, false).ids).toEqual([0, 1]);
  });
  it('requires a written override before recording a rejected claim', () => {
    expect(check(0)).toMatch(/^Pass/);
    expect(check(1)).toContain('limit');
    expect(check(2)).toContain('already');
    expect(advance('rejected', 'Record payment', 'ok')).toBe('rejected');
    expect(advance('rejected', 'Override rejection', '  ')).toBe('rejected');
    expect(advance('rejected', 'Override rejection', 'New evidence')).toBe('cleared');
    expect(advance('cleared', 'Record payment', '')).toBe('paid');
  });
  it('flags a simulated crossing only above 60', () => {
    expect(severity(60)).toContain('Medium');
    expect(severity(61)).toContain('High');
    expect(report(0, 2, 60)).toContain('No zone alert');
    expect(report(1, 2, 61)).toContain('Review');
  });
  it('charges for every printed page and only cancels pending jobs', () => {
    expect(price(pictures[2]!.pages, 2, false)).toBe(16);
    expect(price(8, 2, true)).toBe(80);
    expect(move(1, true)).toBe(0);
    expect(move(2, true)).toBe(2);
    expect(move(3)).toBe(4);
    expect(move(4)).toBe(4);
  });
});
