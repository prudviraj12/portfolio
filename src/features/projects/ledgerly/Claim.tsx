'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { Project } from '@/content/schema';
import { playCue } from '@/audio/player';
import { StageAnchor } from '@/stage/StageAnchor';
import { stageLoop } from '@/stage/hooks';
import { useStage } from '@/stage/store';
import {
  act,
  analyse,
  open,
  read,
  rupees,
  SAMPLES,
  STATUS,
  STEPS,
  verdict,
  type Action,
  type Claim as ClaimState,
  type Status,
} from './claims';
import { Receipt, type Field } from './Receipt';
import styles from './Claim.module.css';

const SCAN = 2300;
const FIELDS: readonly Field[] = ['merchant', 'date', 'invoice', 'category', 'tax', 'total'];
const FIELD_NAMES = { merchant: 'merchant', date: 'date', invoice: 'invoice number' } as const;
const TASK: Record<Status, string> = {
  draft: 'You are the employee.',
  manager: 'Now you are the manager.',
  finance: 'Now you are finance.',
  returned: 'You are the employee again.',
  rejected: 'You are finance. A rejection can be overridden, but never silently.',
  approved: 'You are finance. The money is sent elsewhere. Here it is only written down.',
  paid: 'The claim is closed.',
};

export function Claim({ demo }: { demo: Project['demo'] }) {
  const [claim, setClaim] = useState<ClaimState>(() => open(SAMPLES[0]!));
  const [scanning, setScanning] = useState(false);
  const [marked, setMarked] = useState<ReadonlySet<Field>>(new Set());
  const [why, setWhy] = useState('');
  const [refused, setRefused] = useState(false);
  const [said, say] = useState('');
  const sheet = useRef<HTMLDivElement>(null);
  const note = useRef<HTMLTextAreaElement>(null);
  const reasonId = useId();
  const calm = useStage((state) => state.motion === 'reduced');
  const { sample, status, entries } = claim;
  const steps = STEPS[status];
  const written = steps.find((step) => step.reason);

  const finish = (): void => {
    setScanning(false);
    setMarked(new Set(FIELDS));
    setClaim((current) => read(current));
    playCue('confirm');
    say(
      verdict(sample) === 'pass'
        ? 'The receipt was read. Every check passed.'
        : `The receipt was read. ${analyse(sample)
            .filter((finding) => finding.result === 'review')
            .map((finding) => finding.reason)
            .join(' ')}`,
    );
  };
  const done = useRef(finish);
  useEffect(() => {
    done.current = finish;
  });

  /* The bar runs over the paper. A field is marked in the moment the light reaches it. */
  useEffect(() => {
    if (!scanning) return;
    const paper = sheet.current?.querySelector('[data-receipt]');
    if (!paper) return;
    const frame = paper.getBoundingClientRect();
    stageLoop.poke(SCAN + 600);
    const timers = [...paper.querySelectorAll<HTMLElement>('[data-field]')].map((line) => {
      const box = line.getBoundingClientRect();
      const at = (box.top + box.height / 2 - frame.top) / frame.height;
      return window.setTimeout(() => {
        setMarked((before) => new Set([...before, line.dataset.field as Field]));
        playCue('tick');
      }, at * SCAN);
    });
    timers.push(window.setTimeout(() => done.current(), SCAN + 80));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [scanning]);

  const choose = (id: string): void => {
    setClaim(open(SAMPLES.find((entry) => entry.id === id)!));
    setScanning(false);
    setMarked(new Set());
    setWhy('');
    setRefused(false);
  };
  const press = (action: Action): void => {
    const result = act(claim, action, why);
    if (result.refused === 'reason') {
      setRefused(true);
      playCue('refuse');
      note.current?.focus();
      return;
    }
    setClaim(result.claim);
    setWhy('');
    setRefused(false);
    playCue(
      result.claim.status === 'paid'
        ? 'score'
        : action === 'reject' || action === 'return'
          ? 'undo'
          : 'confirm',
    );
    say(
      `${result.claim.entries.at(-1)?.what}. Status: ${STATUS[result.claim.status]}. ${TASK[result.claim.status]}`,
    );
  };

  const phase = status === 'paid' ? 'paid' : scanning ? 'scanning' : claim.read ? 'read' : 'waiting';
  return (
    <section id="demo" className={styles.claim} aria-labelledby="demo-title">
      <div className={styles.desk}>
        <div ref={sheet} className={styles.sheet} data-phase={phase}>
          <Receipt key={sample.id} sample={sample} id="claim" fields={marked} />
          <div className={styles.bar}>
            <StageAnchor
              id="ledgerly-bar"
              theme="ledgerly"
              shape={status === 'paid' ? 'coin' : 'bar'}
              poster={false}
              rotation={status === 'paid' ? [0.04, 0.34, -0.12] : [0.12, 0, 0]}
              steady={status !== 'paid'}
              ground={0}
              priority={0.35}
              className={styles.fill}
            />
          </div>
          {status === 'paid' ? <p className={styles.paid}>Paid, {rupees(sample.total)}</p> : null}
        </div>
      </div>

      <div className={styles.book}>
        <header>
          <h2 id="demo-title">{demo.title}</h2>
          <p>{demo.introduction}</p>
          <p className={styles.notice}>{demo.notice}</p>
        </header>

        <fieldset className={styles.samples}>
          <legend>Choose a claim</legend>
          {SAMPLES.map((entry) => (
            <label key={entry.id}>
              <input
                type="radio"
                name="ledgerly-sample"
                checked={entry.id === sample.id}
                onChange={() => choose(entry.id)}
              />
              <span>{entry.number}</span>
              <span>{entry.label}</span>
              <span>{rupees(entry.total)}</span>
            </label>
          ))}
        </fieldset>

        {claim.read ? (
          <div className={styles.findings}>
            <h3>
              The analysis says <em data-result={verdict(sample)}>{verdict(sample)}</em>
            </h3>
            <ul role="list">
              {analyse(sample).map((finding) => (
                <li key={finding.name} data-result={finding.result}>
                  <strong>{finding.name}</strong>
                  <span>
                    {finding.reason}
                    {finding.fix ? <small>{finding.fix}</small> : null}
                  </span>
                  <b>{finding.result}</b>
                </li>
              ))}
            </ul>
            {sample.misread ? (
              <p className={styles.readings}>
                The machine read the {FIELD_NAMES[sample.misread.field]} as{' '}
                <code>
                  <del>{sample.misread.text}</del>
                </code>
                . A person corrected it to{' '}
                <code>
                  <ins>{sample[sample.misread.field]}</ins>
                </code>
                . Both readings stay on record.
              </p>
            ) : null}
          </div>
        ) : null}

        <div className={styles.task}>
          <p className={styles.status}>
            <span>Status</span> <strong>{STATUS[status]}</strong>
          </p>
          <p>{claim.read ? TASK[status] : 'Nobody has looked at this receipt yet.'}</p>
          {claim.read && written ? (
            <div className={styles.reason}>
              <label htmlFor={reasonId}>
                {written.action === 'override' ? 'Reason for the override' : 'Note for the reviewer'}
              </label>
              <textarea
                ref={note}
                id={reasonId}
                rows={2}
                maxLength={160}
                value={why}
                aria-invalid={refused}
                aria-describedby={refused ? `${reasonId}-error` : undefined}
                onChange={(event) => {
                  setWhy(event.target.value);
                  setRefused(false);
                }}
              />
              {refused ? (
                <p id={`${reasonId}-error`} role="alert">
                  Refused. This step needs a written reason.
                </p>
              ) : null}
            </div>
          ) : null}
          <div className={styles.actions}>
            {!claim.read ? (
              <button
                type="button"
                data-main
                disabled={scanning}
                onClick={() => {
                  if (calm) finish();
                  else setScanning(true);
                }}
              >
                {scanning ? 'Reading' : 'Read the receipt'}
              </button>
            ) : (
              steps.map((step, i) => (
                <button
                  key={step.action}
                  type="button"
                  data-main={i === 0 || undefined}
                  onClick={() => press(step.action)}
                >
                  {step.label}
                </button>
              ))
            )}
            {claim.read ? (
              <button type="button" onClick={() => choose(sample.id)}>
                Start again
              </button>
            ) : null}
          </div>
        </div>

        <table className={styles.entries}>
          <caption>Everything that happened to claim {sample.number}</caption>
          <thead>
            <tr>
              <th scope="col">Who</th>
              <th scope="col">What</th>
              <th scope="col">Why</th>
            </tr>
          </thead>
          <tbody>
            {entries.length ? (
              entries.map((entry, i) => (
                <tr key={i}>
                  <td>{entry.who}</td>
                  <td>{entry.what}</td>
                  <td>{entry.why ?? 'No reason needed'}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={3}>Nothing yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="visually-hidden" role="status">
        {said}
      </p>
    </section>
  );
}
