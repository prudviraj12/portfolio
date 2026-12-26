export const samples = [
  { vendor: 'South Line', expense: 'Rail', total: 460, ref: 'SL-72' },
  { vendor: 'Blue Cab', expense: 'Travel', total: 1420, ref: 'BC-19' },
  { vendor: 'River Table', expense: 'Meal', total: 260, ref: 'RT-13' },
];
export function check(i: number) {
  const receipt = samples[i]!;
  return receipt.ref === 'RT-13'
    ? 'Review · This receipt number was already claimed.'
    : receipt.total > 1000
      ? 'Review · Exceeds the example ₹1,000 limit.'
      : 'Pass · Within policy, no duplicate found.';
}
export const actions = {
  new: ['Scan receipt'],
  scanned: ['Manager approve', 'Manager reject'],
  approved: ['Finance approve', 'Finance reject'],
  rejected: ['Override rejection'],
  cleared: ['Record payment'],
  paid: [],
  denied: [],
} as const;
export type Status = keyof typeof actions;
type Action = (typeof actions)[Status][number];
const target: Record<Action, Status> = {
  'Scan receipt': 'scanned',
  'Manager approve': 'approved',
  'Manager reject': 'rejected',
  'Finance approve': 'cleared',
  'Finance reject': 'denied',
  'Override rejection': 'cleared',
  'Record payment': 'paid',
};
export function advance(status: Status, action: Action, reason: string) {
  if (
    !(actions[status] as readonly Action[]).includes(action) ||
    (action === 'Override rejection' && !reason.trim())
  )
    return status;
  return target[action];
}
