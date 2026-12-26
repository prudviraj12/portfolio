import { describe, expect, it } from 'vitest';
import { assess, PATIENTS, orderQueue, pressureContradicts } from '@/features/projects/opd-triage/simulation';
import { SAMPLE_PHOTOS, photoSource } from '@/features/projects/gallery-organizer/photos';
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
});
