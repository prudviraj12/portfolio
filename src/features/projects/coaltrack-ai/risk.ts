/** Rules of the invented monitoring system. No React in here, so every rule can be tested on its own. */

export type Severity = 'low' | 'medium' | 'high' | 'critical';
export interface Reading {
  /** Invented gas level in percent, 0 to 2. */
  gas: number;
  /** Invented dust level, PM10 in micrograms per cubic metre, 0 to 400. */
  dust: number;
}
export const MOST_GAS = 2;
export const MOST_DUST = 400;
/** The project warns above this score. */
export const LIMIT = 60;

const clamp = (value: number, most: number): number =>
  Number.isFinite(value) ? Math.min(most, Math.max(0, value)) : 0;

/** Made up for this page: gas counts for 60 points, dust for 40. */
export const score = ({ gas, dust }: Reading): number =>
  Math.round((clamp(gas, MOST_GAS) / MOST_GAS) * 60 + (clamp(dust, MOST_DUST) / MOST_DUST) * 40);

/** One scale for the whole page. */
export const severityOf = (value: number): Severity =>
  value > 80 ? 'critical' : value > LIMIT ? 'high' : value > 30 ? 'medium' : 'low';
export const SEVERITIES: readonly Severity[] = ['low', 'medium', 'high', 'critical'];

/** The same scale as light, linear red, green and blue. For all lamps at once. */
export const SIGNALS: Readonly<Record<Severity, readonly [number, number, number]>> = {
  low: [0.34, 0.95, 0.6],
  medium: [1.05, 0.74, 0.2],
  high: [1.4, 0.44, 0.04],
  critical: [1.7, 0.13, 0.07],
};

export const START: Readonly<Record<string, Reading>> = {
  station: { gas: 0.1, dust: 60 },
  workshop: { gas: 0.2, dust: 110 },
  pump: { gas: 0.4, dust: 40 },
  haul: { gas: 0.5, dust: 210 },
  conveyor: { gas: 0.4, dust: 260 },
  seam: { gas: 1.1, dust: 180 },
  face: { gas: 0.8, dust: 150 },
};

export const ROLES = [
  'Mine worker',
  'Field supervisor',
  'Mine manager',
  'Safety inspector',
  'Administrator',
] as const;
export type Role = (typeof ROLES)[number];

export const gasText = (gas: number): string => `${gas.toFixed(1)} %`;
export const dustText = (dust: number): string => `${Math.round(dust)} µg/m³`;

/** The same fact, told to five people. */
export function tell(role: Role, area: string, reading: Reading): string {
  const value = score(reading);
  const over = value > LIMIT;
  switch (role) {
    case 'Mine worker':
      return over ? `${area} is marked as a zone to avoid.` : `${area} is not marked.`;
    case 'Field supervisor':
      return over ? `${area} went above ${LIMIT}. A check is asked for.` : `Nothing to check in ${area}.`;
    case 'Mine manager':
      return over ? `One more zone above ${LIMIT}: ${area}, now ${value}.` : `${area} stands at ${value}.`;
    case 'Safety inspector':
      return `${area}: gas ${gasText(reading.gas)}, dust ${dustText(reading.dust)}, risk ${value}. ${over ? 'Crossing recorded.' : 'No crossing.'}`;
    case 'Administrator':
      return `The sensor in ${area} is reporting. No account is affected.`;
  }
}

export interface Event {
  id: number;
  area: string;
  text: string;
  over: boolean;
}
/** A line is written only when the limit is crossed, in either direction. */
export function crossing(area: string, before: Reading, after: Reading): Omit<Event, 'id'> | null {
  const [from, to] = [score(before), score(after)];
  if (from <= LIMIT && to > LIMIT) return { area, over: true, text: `${area} rose above ${LIMIT}` };
  if (from > LIMIT && to <= LIMIT) return { area, over: false, text: `${area} is back at ${to}` };
  return null;
}
