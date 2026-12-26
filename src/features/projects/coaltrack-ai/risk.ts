export const zones = ['Lift', 'Haul road', 'East seam'];
export const roles = ['Worker', 'Supervisor', 'Manager', 'Inspector', 'Administrator'];
export const severity = (value: number) =>
  value > 80 ? '◆ Critical' : value > 60 ? '▲ High' : value > 30 ? '■ Medium' : '● Low';
export function report(role: number, index: number, value: number) {
  const alert = value > 60;
  return [
    alert ? 'Zone flagged by the simulation.' : 'No zone alert.',
    alert ? 'Review this zone’s reading.' : 'No review requested.',
    alert ? 'Zone marked for review on the mine summary.' : 'No new flag on the mine summary.',
    alert ? 'A reading above 60 appears in the inspection log.' : 'No new limit crossing.',
    'Sensor ' + (index + 1) + ' belongs to the demo mine.',
  ][role];
}
