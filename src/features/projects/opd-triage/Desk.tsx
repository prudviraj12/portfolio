'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Project } from '@/content/schema';
import { prefersReducedMotion } from '@/lib/preferences';
import { useScrollProgress } from '@/stage/hooks';
import { StageMarker } from '@/stage/StageMarker';
import { feelPulse } from './signals';
import {
  assess,
  checkRules,
  DEPARTMENTS,
  LEVELS,
  orderQueue,
  PATIENTS,
  pressureContradicts,
  REASONS,
  type Assessment,
  type Decision,
  type Finding,
  type Level,
  type Patient,
  type VitalKey,
} from './simulation';
import { traceFor } from './trace';
import styles from './Desk.module.css';

const LAST_STEP = 3;
const STEP_AT = [420, 1050, 1700];
const levels = [1, 2, 3, 4, 5] as const;

const reading: Record<VitalKey, { label: string; unit: string; show: (patient: Patient) => string | null }> =
  {
    oxygen: { label: 'Oxygen', unit: '%', show: ({ vitals }) => vitals.oxygen?.toString() ?? null },
    pulse: { label: 'Pulse', unit: 'per min', show: ({ vitals }) => vitals.pulse?.toString() ?? null },
    pressure: {
      label: 'Blood pressure',
      unit: 'mmHg',
      show: ({ vitals }) => vitals.pressure?.join('/') ?? null,
    },
    temperature: {
      label: 'Temperature',
      unit: '°C',
      show: ({ vitals }) => vitals.temperature?.toFixed(1) ?? null,
    },
  };

export function LevelMark({ level, children }: { level: Level; children?: ReactNode }) {
  return (
    <span className={styles.level} data-level={level}>
      <b>{level}</b>
      <span>
        <span className="visually-hidden">Level {level}: </span>
        {LEVELS[level]}
        {children}
      </span>
    </span>
  );
}

/** The four stops of a visit, and what happened at each of them. */
function stops(result: Assessment): { name: string; outcome: string; tone?: 'alert' | 'skip' | 'ask' }[] {
  const serious = result.findings.filter((finding) => finding.floor <= 2).length;
  return [
    { name: 'Intake', outcome: 'Read' },
    {
      name: 'Safety rules',
      outcome: serious ? `${serious} ${serious === 1 ? 'alert' : 'alerts'}` : 'Nothing critical',
      ...(serious ? { tone: 'alert' as const } : {}),
    },
    result.by === 'rules'
      ? { name: 'Model', outcome: 'Not asked', tone: 'skip' }
      : result.by === 'abstained'
        ? { name: 'Model', outcome: 'Will not guess', tone: 'ask' }
        : { name: 'Model', outcome: `Suggests Level ${result.level}` },
    { name: 'Nurse', outcome: 'Decides' },
  ];
}

/** `run` changes whenever the strip should be drawn again from the left. */
function Trace({ result, step, run }: { result: Assessment; step: number; run: string }) {
  const path = useMemo(() => traceFor(result.by), [result.by]);
  return (
    <div className={styles.trace}>
      <div className={styles.paper} data-route="strip">
        <svg
          key={run}
          viewBox="0 0 1000 120"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
          data-by={result.by}
          data-running={step < LAST_STEP || undefined}
        >
          <path d={path.drawn} />
          {path.skipped ? <path d={path.skipped} className={styles.skipped} /> : null}
        </svg>
      </div>
      <ol role="list">
        {stops(result).map((stop, i) => (
          <li key={stop.name} data-reached={step >= i || undefined} data-tone={stop.tone}>
            <strong>{stop.name}</strong>
            <span>{step >= i ? stop.outcome : ' '}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Intake({ patient, findings, checked }: { patient: Patient; findings: Finding[]; checked: boolean }) {
  const phraseFound = findings.some((finding) => finding.id === 'phrase');
  return (
    <div className={styles.intake}>
      <h3>
        {patient.name}, {patient.age}
        <span>Arrived {patient.arrival}</span>
      </h3>
      <blockquote>
        “
        {patient.complaint.map((part) =>
          part.flag && phraseFound ? (
            <mark key={part.text} data-on={checked || undefined}>
              {part.text}
            </mark>
          ) : (
            <span key={part.text}>{part.text}</span>
          ),
        )}
        ”
      </blockquote>
      <dl className={styles.vitals}>
        {(Object.keys(reading) as VitalKey[]).map((key) => {
          const { label, unit, show } = reading[key];
          const value = show(patient);
          const finding = findings.find((item) => item.vital === key);
          const contradicts = key === 'pressure' && pressureContradicts(patient.vitals.pressure);
          const note =
            value === null
              ? 'Not recorded'
              : contradicts
                ? 'Contradicts itself, not used'
                : finding
                  ? finding.text.replace(
                      /^(Oxygen saturation|Pulse|Systolic pressure|Temperature)( of)? /,
                      '',
                    )
                  : 'No limit crossed';
          const state = value === null || contradicts ? 'missing' : finding ? 'alert' : 'fine';
          return (
            <div key={key} data-state={checked ? state : undefined}>
              <dt>{label}</dt>
              <dd>
                <b>{value ?? '–'}</b>
                {value === null ? null : <small>{unit}</small>}
                <span>{checked ? note.charAt(0).toUpperCase() + note.slice(1) : ' '}</span>
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

function ChangeForm({
  patient,
  suggested,
  onSave,
  onCancel,
}: {
  patient: Patient;
  suggested: Assessment;
  onSave: (decision: Decision) => void;
  onCancel: (() => void) | null;
}) {
  const id = useId();
  const [level, setLevel] = useState<Level | null>(suggested.level);
  const [department, setDepartment] = useState(suggested.department ?? '');
  const [reason, setReason] = useState('');
  const [missing, setMissing] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => form.current?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true }), []);

  return (
    <form
      ref={form}
      className={styles.change}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!level) return setMissing('Choose a level first.');
        if (!department) return setMissing('Choose a department.');
        if (!reason) return setMissing('Choose a reason. The prototype never records a change without one.');
        onSave({ patient: patient.id, level, department, reason });
      }}
    >
      <fieldset>
        <legend>Level</legend>
        <div className={styles.levels}>
          {levels.map((value) => (
            <label key={value} data-level={value}>
              <input
                type="radio"
                name={`${id}-level`}
                value={value}
                checked={level === value}
                onChange={() => setLevel(value)}
              />
              <b>{value}</b>
              <span>{LEVELS[value]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className={styles.department}>
        <span>Department</span>
        <select value={department} onChange={(event) => setDepartment(event.target.value)}>
          <option value="" disabled>
            Choose one
          </option>
          {DEPARTMENTS.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      <fieldset className={styles.reasons}>
        <legend>Reason</legend>
        {REASONS.map((text) => (
          <label key={text}>
            <input
              type="radio"
              name={`${id}-reason`}
              checked={reason === text}
              onChange={() => setReason(text)}
            />
            <span>{text}</span>
          </label>
        ))}
      </fieldset>
      <p className={styles.missing} role="alert">
        {missing}
      </p>
      <div className={styles.actions}>
        <button type="submit" className={styles.primary}>
          Save decision
        </button>
        {onCancel ? (
          <button type="button" className={styles.secondary} onClick={onCancel}>
            Keep the suggestion
          </button>
        ) : null}
      </div>
    </form>
  );
}

function Queue({ decisions }: { decisions: Decision[] }) {
  const queue = orderQueue(decisions);
  return (
    <section className={styles.queue} aria-labelledby="desk-queue">
      <h3 id="desk-queue">The queue</h3>
      {queue.length === 0 ? (
        <p className={styles.empty}>Empty. It fills as you decide, most urgent first.</p>
      ) : null}
      {/* One element per patient that keeps its identity, so a change of place is a movement. */}
      <ol style={{ '--count': queue.length } as React.CSSProperties}>
        {queue
          .map((decision, place) => ({
            decision,
            place,
            patient: PATIENTS.find((item) => item.id === decision.patient)!,
          }))
          .sort((a, b) => a.patient.id.localeCompare(b.patient.id))
          .map(({ decision, place, patient }) => (
            <li
              key={patient.id}
              data-level={decision.level}
              style={{ '--place': place } as React.CSSProperties}
            >
              <i aria-hidden="true">{place + 1}</i>
              <strong>
                <span className="visually-hidden">Place {place + 1}: </span>
                {patient.name}
              </strong>
              <span>
                Level {decision.level}, {decision.department}
              </span>
            </li>
          ))}
      </ol>
    </section>
  );
}

/** The light in the hall beats with whoever is at the desk. */
function feel(id: string): void {
  const patient = PATIENTS.find((item) => item.id === id)!;
  feelPulse(
    patient.vitals.pulse,
    checkRules(patient).some((finding) => finding.floor <= 2),
  );
}

/** Three fictional patients. The visitor reads what the system suggests and decides as the nurse. */
export function Desk({ demo }: { demo: Project['demo'] }) {
  const [currentId, setCurrentId] = useState(PATIENTS[0]!.id);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [changing, setChanging] = useState(false);
  const [step, setStep] = useState(LAST_STEP);
  const [run, setRun] = useState(0);
  const timers = useRef<number[]>([]);
  const root = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const after = useRef<HTMLButtonElement>(null);
  const name = useId();

  const patient = PATIENTS.find((item) => item.id === currentId)!;
  const result = useMemo(() => assess(patient), [patient]);
  const decision = decisions.find((item) => item.patient === patient.id);
  const next = PATIENTS.find(
    (item) => item.id !== patient.id && !decisions.some((made) => made.patient === item.id),
  );
  const finished = decisions.length === PATIENTS.length;
  const ready = step >= LAST_STEP;

  useScrollProgress('opd-desk', root, { start: 'top 96%', end: 'top 14%' });

  const play = useCallback((id: string) => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    if (prefersReducedMotion()) return setStep(LAST_STEP);
    feel(id);
    setStep(0);
    setRun((count) => count + 1);
    timers.current = STEP_AT.map((ms, i) => window.setTimeout(() => setStep(i + 1), ms));
  }, []);

  /* The first patient is worked through when the desk comes into view, not before. */
  useEffect(() => {
    const node = panel.current;
    if (!node || prefersReducedMotion()) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        play(PATIENTS[0]!.id);
      },
      { threshold: 0.3 },
    );
    observer.observe(node);
    const pending = timers;
    return () => {
      observer.disconnect();
      pending.current.forEach(clearTimeout);
    };
  }, [play]);

  const open = (id: string): void => {
    if (id === currentId) return;
    setCurrentId(id);
    setChanging(false);
    if (decisions.some((made) => made.patient === id)) {
      setStep(LAST_STEP);
      feel(id);
    } else play(id);
  };

  const decide = (made: Decision): void => {
    setDecisions((all) => [...all.filter((item) => item.patient !== made.patient), made]);
    setChanging(false);
    requestAnimationFrame(() => after.current?.focus({ preventScroll: true }));
  };

  const restart = (): void => {
    setDecisions([]);
    setChanging(false);
    setCurrentId(PATIENTS[0]!.id);
    play(PATIENTS[0]!.id);
  };

  return (
    <section ref={root} className={styles.demo} id="demo" aria-labelledby="demo-title" data-route="desk">
      <header className={styles.heading} data-copy>
        <h2 id="demo-title">{demo.title}</h2>
        <p>{demo.introduction}</p>
        <p className={styles.notice}>{demo.notice}</p>
      </header>

      <div ref={panel} className={styles.panel} data-keys>
        <fieldset className={styles.waiting}>
          <legend>Waiting for review</legend>
          {PATIENTS.map((item) => {
            const made = decisions.find((entry) => entry.patient === item.id);
            return (
              <label key={item.id}>
                <input
                  type="radio"
                  name={name}
                  checked={item.id === currentId}
                  onChange={() => open(item.id)}
                />
                <span className={styles.who}>
                  <strong>{item.name}</strong>
                  <span>{item.arrival}</span>
                </span>
                <span className={styles.status}>
                  {made ? `Level ${made.level}, ${made.reason ? 'changed' : 'confirmed'}` : 'Not reviewed'}
                </span>
              </label>
            );
          })}
        </fieldset>

        <div className={styles.sheet} data-route="sheet">
          <StageMarker id="opd-strip-desk" className={styles.glow} />
          <Trace result={result} step={step} run={`${patient.id}-${run}`} />
          <div className={styles.columns}>
            <Intake patient={patient} findings={result.findings} checked={step >= 1} />

            <div className={styles.suggestion} aria-live="polite" data-ready={ready || undefined}>
              {!ready ? (
                <p className={styles.working}>Reading the intake</p>
              ) : decision ? (
                <>
                  <h3>Your decision</h3>
                  <LevelMark level={decision.level} />
                  <p className={styles.where}>{decision.department}</p>
                  <p>{decision.reason ? `Changed. ${decision.reason}.` : 'Confirmed as suggested.'}</p>
                  {finished ? (
                    <p className={styles.closing}>
                      All three are decided.{' '}
                      {PATIENTS.find((item) => item.id === orderQueue(decisions)[0]!.patient)!.name} is seen
                      first
                      {orderQueue(decisions)[0]!.patient === 'suresh' ? ', although Suresh arrived last' : ''}
                      .
                    </p>
                  ) : null}
                  <div className={styles.actions}>
                    {next ? (
                      <button
                        ref={after}
                        type="button"
                        className={styles.primary}
                        onClick={() => open(next.id)}
                      >
                        Next: {next.name}
                      </button>
                    ) : (
                      <button ref={after} type="button" className={styles.primary} onClick={restart}>
                        Start the shift again
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <h3>{result.by === 'abstained' ? 'No suggestion' : 'Suggestion'}</h3>
                  {result.level ? <LevelMark level={result.level} /> : null}
                  {result.department ? <p className={styles.where}>{result.department}</p> : null}
                  {result.by === 'rules' ? (
                    <>
                      <p>Set by the safety rules:</p>
                      <ul className={styles.signs}>
                        {result.findings.map((finding) => (
                          <li key={finding.id}>{finding.text}</li>
                        ))}
                      </ul>
                    </>
                  ) : result.by === 'model' ? (
                    <p>No rule was triggered, so the model rated the visit. It found no warning signs.</p>
                  ) : (
                    <p>
                      The complaint says little, two readings are missing and one contradicts itself. The
                      system does not guess. You decide.
                    </p>
                  )}
                  {changing || result.by === 'abstained' ? (
                    <ChangeForm
                      key={patient.id}
                      patient={patient}
                      suggested={result}
                      onSave={decide}
                      onCancel={result.by === 'abstained' ? null : () => setChanging(false)}
                    />
                  ) : (
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={styles.primary}
                        onClick={() =>
                          decide({
                            patient: patient.id,
                            level: result.level!,
                            department: result.department!,
                            reason: null,
                          })
                        }
                      >
                        Confirm Level {result.level}
                      </button>
                      <button type="button" className={styles.secondary} onClick={() => setChanging(true)}>
                        Change it
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        <Queue decisions={decisions} />
      </div>
    </section>
  );
}
