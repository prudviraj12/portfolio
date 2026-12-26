/**
 * A small, readable subset of how the prototype decides. Three fictional patients, fixed readings and the
 * published limits. Nothing here accepts input from a visitor and nothing here is medical advice.
 */

export type Level = 1 | 2 | 3 | 4 | 5;

export const LEVELS: Record<Level, string> = {
  1: 'Resuscitation',
  2: 'Emergent',
  3: 'Urgent',
  4: 'Less urgent',
  5: 'Non-urgent',
};

export const EMERGENCY = 'Emergency / Casualty';
export const DEPARTMENTS = [
  EMERGENCY,
  'General Medicine',
  'Cardiology',
  'ENT',
  'Orthopaedics',
  'Pulmonology',
  'Psychiatry',
] as const;

export interface Vitals {
  oxygen: number | null;
  pulse: number | null;
  pressure: readonly [systolic: number, diastolic: number] | null;
  temperature: number | null;
}
export type VitalKey = keyof Vitals;

export interface Patient {
  id: string;
  name: string;
  age: number;
  arrival: string;
  /** The complaint, cut so that phrases a rule reacts to can be marked. */
  complaint: readonly { text: string; flag?: 'chest-pain' | 'sweating' }[];
  vitals: Vitals;
  /** What the model returns in this fixed example. Null when the intake is too thin for it. */
  model: { level: Level; department: string } | null;
}

export const PATIENTS: readonly Patient[] = [
  {
    id: 'asha',
    name: 'Asha',
    age: 31,
    arrival: '10:18',
    complaint: [{ text: 'Sore throat and a mild fever for two days.' }],
    vitals: { oxygen: 98, pulse: 88, pressure: [118, 76], temperature: 37.8 },
    model: { level: 4, department: 'ENT' },
  },
  {
    id: 'imran',
    name: 'Imran',
    age: 44,
    arrival: '10:31',
    complaint: [{ text: 'Not feeling well.' }],
    vitals: { oxygen: null, pulse: null, pressure: [70, 110], temperature: 36.9 },
    model: null,
  },
  {
    id: 'suresh',
    name: 'Suresh',
    age: 58,
    arrival: '10:42',
    complaint: [
      { text: 'Chest pain', flag: 'chest-pain' },
      { text: ' since this morning, and ' },
      { text: 'sweating', flag: 'sweating' },
      { text: ' a lot.' },
    ],
    vitals: { oxygen: 90, pulse: 118, pressure: [138, 86], temperature: 36.8 },
    model: null,
  },
];

export interface Finding {
  id: string;
  text: string;
  /** The visit can not be rated less urgent than this. */
  floor: Level;
  vital?: VitalKey;
}

/** A systolic value at or below the diastolic one is a typing mistake, so neither is used. */
export const pressureContradicts = (pressure: Vitals['pressure']): boolean =>
  pressure !== null && pressure[0] <= pressure[1];

export function checkRules(patient: Patient): Finding[] {
  const { oxygen, pulse, pressure, temperature } = patient.vitals;
  const said = new Set(patient.complaint.flatMap((part) => (part.flag ? [part.flag] : [])));
  const findings: Finding[] = [];
  if (said.has('chest-pain') && said.has('sweating'))
    findings.push({ id: 'phrase', text: 'Chest pain with sweating', floor: 2 });
  if (oxygen !== null && oxygen < 85)
    findings.push({ id: 'oxygen', text: 'Oxygen saturation below 85%', floor: 1, vital: 'oxygen' });
  else if (oxygen !== null && oxygen < 92)
    findings.push({ id: 'oxygen', text: 'Oxygen saturation below 92%', floor: 2, vital: 'oxygen' });
  if (pulse !== null && pulse >= 131)
    findings.push({ id: 'pulse', text: 'Pulse of 131 or more', floor: 2, vital: 'pulse' });
  else if (pulse !== null && pulse >= 111)
    findings.push({ id: 'pulse', text: 'Pulse above 110', floor: 3, vital: 'pulse' });
  if (pressure && !pressureContradicts(pressure) && pressure[0] <= 90)
    findings.push({ id: 'pressure', text: 'Systolic pressure of 90 or less', floor: 2, vital: 'pressure' });
  if (temperature !== null && temperature <= 35)
    findings.push({
      id: 'temperature',
      text: 'Temperature of 35 °C or less',
      floor: 2,
      vital: 'temperature',
    });
  return findings;
}

export interface Assessment {
  /** Who produced the suggestion. `abstained` means nobody did, on purpose. */
  by: 'rules' | 'model' | 'abstained';
  level: Level | null;
  department: string | null;
  findings: Finding[];
}

/** Rules first, then the model, and no guess when there is too little to go on. */
export function assess(patient: Patient): Assessment {
  const findings = checkRules(patient);
  const floor = findings.reduce<Level>(
    (lowest, finding) => (finding.floor < lowest ? finding.floor : lowest),
    5,
  );
  if (floor <= 2) return { by: 'rules', level: floor, department: EMERGENCY, findings };
  if (!patient.model) return { by: 'abstained', level: null, department: null, findings };
  /* The model may agree with a rule or be more careful. It can never lower the urgency. */
  const level = Math.min(patient.model.level, floor) as Level;
  return { by: 'model', level, department: patient.model.department, findings };
}

export const REASONS = [
  'Looks more unwell than the readings suggest',
  'A reading was repeated and has changed',
  'A known condition is missing from the intake',
] as const;

export interface Decision {
  patient: string;
  level: Level;
  department: string;
  /** Null when the suggestion was confirmed as it was. */
  reason: string | null;
}

/** Most urgent first. Arrival time breaks ties. */
export function orderQueue(decisions: readonly Decision[]): Decision[] {
  const arrival = (id: string): string => PATIENTS.find((patient) => patient.id === id)?.arrival ?? '';
  return [...decisions].sort(
    (a, b) => a.level - b.level || arrival(a.patient).localeCompare(arrival(b.patient)),
  );
}

/** The waiting line in the opening. Fictional, in order of arrival. Exactly one of them can not wait. */
export const WAITING = [
  { time: '9:02', reason: 'Repeat prescription' },
  { time: '9:05', reason: 'Skin rash' },
  { time: '9:09', reason: 'Knee pain' },
  { time: '9:12', reason: 'Cough' },
  { time: '9:16', reason: 'Earache' },
  { time: '9:20', reason: 'Back pain' },
  { time: '9:24', reason: 'Chest pain, sweating' },
  { time: '9:27', reason: 'Dressing change' },
] as const;
export const URGENT = 6;
