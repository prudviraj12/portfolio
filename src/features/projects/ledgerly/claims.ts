/** Rules of the claim demonstration. No React in here, so every rule can be tested on its own. */

export type Status = 'draft' | 'manager' | 'finance' | 'returned' | 'rejected' | 'approved' | 'paid';
export type Role = 'Employee' | 'Manager' | 'Finance' | 'Analysis';

export interface Line {
  text: string;
  amount?: string;
}
export interface Sample {
  id: 'ride' | 'dinner' | 'paper';
  /** What makes this one interesting, as a label for the choice. */
  label: string;
  number: string;
  merchant: string;
  /** What the machine read where it differs from the printed text. A person corrected it. */
  misread?: { field: 'merchant' | 'date' | 'invoice'; text: string };
  place: string;
  date: string;
  invoice: string;
  category: 'Travel' | 'Meals' | 'Supplies';
  lines: readonly Line[];
  tax: number;
  total: number;
}

/** Invented limits in rupees for one receipt. */
export const LIMITS: Readonly<Record<Sample['category'], number>> = {
  Travel: 1500,
  Meals: 2500,
  Supplies: 2000,
};

export const SAMPLES: readonly Sample[] = [
  {
    id: 'ride',
    label: 'An ordinary ride',
    number: '0042',
    merchant: 'City Auto',
    misread: { field: 'merchant', text: 'City Aut0' },
    place: 'Station stand',
    date: '03 Dec 2026',
    invoice: 'CA-2207',
    category: 'Travel',
    lines: [
      { text: 'Station to client office', amount: '290.00' },
      { text: 'Waiting, 10 min', amount: '34.00' },
    ],
    tax: 16,
    total: 340,
  },
  {
    id: 'dinner',
    label: 'A long dinner',
    number: '0043',
    merchant: 'Terrace Kitchen',
    misread: { field: 'date', text: '08 Dec 2026' },
    place: 'Lake road',
    date: '03 Dec 2026',
    invoice: 'TK-0918',
    category: 'Meals',
    lines: [
      { text: '6 x Set dinner', amount: '2,700.00' },
      { text: '6 x Lime soda', amount: '330.00' },
    ],
    tax: 150,
    total: 3180,
  },
  {
    id: 'paper',
    label: 'One that looks familiar',
    number: '0044',
    merchant: 'Paper Point',
    place: 'Market lane',
    date: '27 Nov 2026',
    invoice: 'PP-1184',
    category: 'Supplies',
    lines: [
      { text: '4 x A4 paper', amount: '720.00' },
      { text: '2 x Marker set', amount: '100.00' },
    ],
    tax: 40,
    total: 860,
  },
];

/** What has been claimed before. Same invoice number and same file count as the same receipt. */
const EARLIER: Readonly<Record<string, string>> = { 'PP-1184': '0031' };

export interface Finding {
  name: string;
  result: 'pass' | 'review';
  reason: string;
  fix?: string;
}
export const rupees = (value: number): string => `₹${value.toLocaleString('en-IN')}`;

/** The analysis can say pass or review. It never approves and never rejects. */
export function analyse(sample: Sample): Finding[] {
  const limit = LIMITS[sample.category];
  const earlier = EARLIER[sample.invoice];
  return [
    { name: 'Image', result: 'pass', reason: 'Sharp enough to read.' },
    { name: 'Details', result: 'pass', reason: 'Merchant, date, amount and invoice number are there.' },
    sample.total > limit
      ? {
          name: 'Policy',
          result: 'review',
          reason: `${rupees(sample.total)} is over the sample limit of ${rupees(limit)} for ${sample.category.toLowerCase()}.`,
          fix: 'Say who was there and why, or claim the part within the limit.',
        }
      : {
          name: 'Policy',
          result: 'pass',
          reason: `Within the sample limit of ${rupees(limit)} for ${sample.category.toLowerCase()}.`,
        },
    earlier
      ? {
          name: 'Duplicate',
          result: 'review',
          reason: `Same invoice number and same file as claim ${earlier}.`,
          fix: `Compare it with claim ${earlier} before anyone pays twice.`,
        }
      : { name: 'Duplicate', result: 'pass', reason: 'Not claimed before.' },
  ];
}
export const verdict = (sample: Sample): Finding['result'] =>
  analyse(sample).some((finding) => finding.result === 'review') ? 'review' : 'pass';

export type Action = 'submit' | 'approve' | 'return' | 'reject' | 'resubmit' | 'override' | 'pay';
interface Step {
  action: Action;
  role: Role;
  label: string;
  to: Status;
  /** Refused without a written reason. */
  reason?: true;
  entry: string;
}
/** Only the next steps that exist. Everything else is refused, whatever a button may say. */
export const STEPS: Readonly<Record<Status, readonly Step[]>> = {
  draft: [
    { action: 'submit', role: 'Employee', label: 'Submit the claim', to: 'manager', entry: 'Submitted' },
  ],
  manager: [
    { action: 'approve', role: 'Manager', label: 'Approve', to: 'finance', entry: 'Approved' },
    {
      action: 'return',
      role: 'Manager',
      label: 'Return',
      to: 'returned',
      entry: 'Returned for a correction',
    },
    { action: 'reject', role: 'Manager', label: 'Reject', to: 'rejected', entry: 'Rejected' },
  ],
  finance: [
    { action: 'approve', role: 'Finance', label: 'Approve', to: 'approved', entry: 'Approved' },
    {
      action: 'return',
      role: 'Finance',
      label: 'Return',
      to: 'returned',
      entry: 'Returned for a correction',
    },
    { action: 'reject', role: 'Finance', label: 'Reject', to: 'rejected', entry: 'Rejected' },
  ],
  returned: [
    {
      action: 'resubmit',
      role: 'Employee',
      label: 'Add a note and send it back',
      to: 'manager',
      reason: true,
      entry: 'Corrected and sent back',
    },
  ],
  rejected: [
    {
      action: 'override',
      role: 'Finance',
      label: 'Override the rejection',
      to: 'approved',
      reason: true,
      entry: 'Overrode the rejection',
    },
  ],
  approved: [
    { action: 'pay', role: 'Finance', label: 'Record the payment', to: 'paid', entry: 'Payment recorded' },
  ],
  paid: [],
};
export const STATUS: Readonly<Record<Status, string>> = {
  draft: 'Draft',
  manager: 'Manager review',
  finance: 'Finance review',
  returned: 'Returned',
  rejected: 'Rejected',
  approved: 'Approved',
  paid: 'Paid',
};

/** Steps on the way from a claim to its reimbursement. A return or a rejection starts again at the bottom. */
export const LEVELS: Readonly<Record<Status, number>> = {
  draft: 0,
  returned: 0,
  rejected: 0,
  manager: 1,
  finance: 2,
  approved: 3,
  paid: 4,
};

export interface Entry {
  who: Role;
  what: string;
  why?: string;
  /** Where the claim stood afterwards. */
  status: Status;
}
export interface Claim {
  sample: Sample;
  status: Status;
  read: boolean;
  entries: readonly Entry[];
}

export const open = (sample: Sample): Claim => ({ sample, status: 'draft', read: false, entries: [] });

/** Reading a receipt writes down what was found. It does not touch the status. */
export function read(claim: Claim): Claim {
  if (claim.read) return claim;
  const concerns = analyse(claim.sample).filter((finding) => finding.result === 'review');
  return {
    ...claim,
    read: true,
    entries: [
      ...claim.entries,
      {
        who: 'Analysis',
        what: concerns.length ? 'Asked for a review' : 'Passed every check',
        why: concerns.map((finding) => finding.reason).join(' ') || undefined,
        status: claim.status,
      },
    ],
  };
}

export type Refusal = 'unknown' | 'unread' | 'reason';
export function act(claim: Claim, action: Action, why = ''): { claim: Claim; refused?: Refusal } {
  const step = STEPS[claim.status].find((candidate) => candidate.action === action);
  if (!step) return { claim, refused: 'unknown' };
  if (!claim.read) return { claim, refused: 'unread' };
  const reason = why.trim().slice(0, 160);
  if (step.reason && !reason) return { claim, refused: 'reason' };
  return {
    claim: {
      ...claim,
      status: step.to,
      entries: [
        ...claim.entries,
        { who: step.role, what: step.entry, why: reason || undefined, status: step.to },
      ],
    },
  };
}

/** The claim as a chart: where it stood at the start and after every entry of its record. */
export const climb = (claim: Claim): { level: number }[] =>
  (['draft', ...claim.entries.map((entry) => entry.status)] as const).map((status) => ({
    level: LEVELS[status],
  }));
