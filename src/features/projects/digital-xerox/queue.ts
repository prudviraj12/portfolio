export const samples = [
  { name: 'Orbit', pages: 4 },
  { name: 'Grid', pages: 2 },
  { name: 'Wave', pages: 8 },
];
export const rate = (colour: boolean) => (colour ? 5 : 1);
export function price(pages: number, copies: number, colour: boolean) {
  return pages * copies * rate(colour);
}
export const queue = ['Configure', 'Pending', 'Printing', 'Completed', 'Collected'];
export const actions = ['Place order', 'Start printing', 'Finish printing', 'Collect token'];
export function move(status: number, cancel = false) {
  if (cancel) return status === 1 ? 0 : status;
  return Math.min(status + 1, queue.length - 1);
}
