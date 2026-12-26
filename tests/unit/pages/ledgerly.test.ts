import { describe, expect, it } from 'vitest';
import {
  act,
  analyse,
  open,
  read,
  SAMPLES,
  STEPS,
  verdict,
  type Action,
  type Claim,
  type Status,
} from '@/features/projects/ledgerly/claims';

const [ride, dinner, paper] = SAMPLES as [(typeof SAMPLES)[0], (typeof SAMPLES)[0], (typeof SAMPLES)[0]];
const ready = (sample = ride): Claim => read(open(sample));
const walk = (claim: Claim, ...actions: (Action | [Action, string])[]): Claim =>
  actions.reduce((current, step) => {
    const [action, why] = Array.isArray(step) ? step : [step];
    const result = act(current, action, why);
    expect(result.refused).toBeUndefined();
    return result.claim;
  }, claim);

describe('the analysis', () => {
  it('passes an ordinary receipt and asks for a review of the other two', () => {
    expect(SAMPLES.map(verdict)).toEqual(['pass', 'review', 'review']);
  });
  it('gives a reason and a suggested fix with every concern', () => {
    for (const sample of SAMPLES)
      for (const finding of analyse(sample)) {
        expect(finding.reason).not.toBe('');
        if (finding.result === 'review') expect(finding.fix).toBeTruthy();
      }
    expect(analyse(dinner).find((finding) => finding.name === 'Policy')?.reason).toContain('₹2,500');
    expect(analyse(paper).find((finding) => finding.name === 'Duplicate')?.reason).toContain('0031');
  });
  it('never changes the status of a claim', () => {
    for (const sample of SAMPLES) expect(read(open(sample)).status).toBe('draft');
  });
  it('adds up: the items and the tax are the total', () => {
    for (const sample of SAMPLES) {
      const items = sample.lines.reduce((sum, line) => sum + Number(line.amount?.replaceAll(',', '')), 0);
      expect(items + sample.tax).toBe(sample.total);
    }
  });
});

describe('a claim', () => {
  it('goes from the employee to the manager, then to finance, then is paid', () => {
    const paid = walk(ready(), 'submit', 'approve', 'approve', 'pay');
    expect(paid.status).toBe('paid');
    expect(paid.entries.map((entry) => entry.who)).toEqual([
      'Analysis',
      'Employee',
      'Manager',
      'Finance',
      'Finance',
    ]);
  });
  it('has to be read before anybody can act', () => {
    expect(act(open(ride), 'submit').refused).toBe('unread');
  });
  it('comes back to the manager after a correction with a note', () => {
    const returned = walk(ready(dinner), 'submit', 'approve', 'return');
    expect(act(returned, 'resubmit').refused).toBe('reason');
    expect(walk(returned, ['resubmit', 'Six guests']).status).toBe('manager');
  });
  it('refuses an override without a written reason, spaces included', () => {
    const rejected = walk(ready(paper), 'submit', 'reject');
    expect(act(rejected, 'override', '   ')).toEqual({ claim: rejected, refused: 'reason' });
    const approved = walk(rejected, ['override', 'Claim 0031 was withdrawn']);
    expect(approved.status).toBe('approved');
    expect(approved.entries.at(-1)?.why).toBe('Claim 0031 was withdrawn');
  });
  it('refuses every step that does not belong to its status', () => {
    const actions: Action[] = ['submit', 'approve', 'return', 'reject', 'resubmit', 'override', 'pay'];
    for (const status of Object.keys(STEPS) as Status[])
      for (const action of actions) {
        const known = STEPS[status].some((step) => step.action === action);
        const { refused } = act({ ...ready(), status }, action, 'because');
        expect(refused).toBe(known ? undefined : 'unknown');
      }
  });
});
