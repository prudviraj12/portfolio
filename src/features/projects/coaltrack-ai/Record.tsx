'use client';

import { useState } from 'react';
import type { Project } from '@/content/schema';
import { ROLES, type Role } from './risk';
import styles from './Record.module.css';

const [WORKER, SUPERVISOR, MANAGER, INSPECTOR, ADMIN] = ROLES;
const EVERYONE = ROLES;

/** One invented record, written as a sentence. Every part of it knows who may read it. */
const PARTS: readonly { text: string; for?: readonly Role[] }[] = [
  { text: 'East seam is marked ' },
  { text: 'high', for: EVERYONE.filter((role) => role !== ADMIN) },
  { text: ' with a risk score of ' },
  { text: '74', for: [SUPERVISOR, MANAGER, INSPECTOR] },
  { text: '. Gas stands at ' },
  { text: '1.6 %', for: [SUPERVISOR, INSPECTOR] },
  { text: ', dust at ' },
  { text: '260 µg/m³', for: [SUPERVISOR, INSPECTOR] },
  { text: '. The morning shift has ' },
  { text: 'six people', for: [SUPERVISOR, MANAGER] },
  { text: ' there. The last inspection found ' },
  { text: 'a worn door seal', for: [SUPERVISOR, MANAGER, INSPECTOR] },
  { text: ', due by ' },
  { text: 'Friday', for: [SUPERVISOR, MANAGER, INSPECTOR] },
  { text: '. One worker wrote: ' },
  { text: '“the dust is back”', for: [MANAGER, INSPECTOR] },
  { text: '. The record belongs to account ' },
  { text: 'demo-05', for: [ADMIN] },
  { text: '.' },
];

/** One fact, seen by five people. What a role may not read is covered, not left out. */
export function Record({ build }: { build: Project['build'] }) {
  const [role, setRole] = useState<Role>(WORKER);
  return (
    <section className={styles.build} aria-labelledby="build">
      <div data-stand="record">
        <h2 id="build">{build.title}</h2>
        <div data-quiet>
          <fieldset className={styles.roles}>
            <legend>Read one example record as</legend>
            {ROLES.map((entry) => (
              <label key={entry}>
                <input
                  type="radio"
                  name="coal-record"
                  checked={role === entry}
                  onChange={() => setRole(entry)}
                />
                <span>{entry}</span>
              </label>
            ))}
          </fieldset>
          <p className={styles.record} aria-live="polite">
            {PARTS.map((part, i) => {
              if (!part.for) return <span key={i}>{part.text}</span>;
              const open = part.for.includes(role);
              return (
                <b key={i} data-open={open || undefined}>
                  <span aria-hidden={!open}>{part.text}</span>
                  {open ? null : <span className="visually-hidden">not shown to this role</span>}
                </b>
              );
            })}
          </p>
          <p className={styles.note}>Record and permissions are an example, made up for this page.</p>
        </div>
      </div>

      <div className={styles.way} data-stand="way">
        <ol role="list" data-quiet>
          {build.flow.map((step) => (
            <li key={step.name}>
              <h3>{step.name}</h3>
              <p>{step.detail}</p>
            </li>
          ))}
        </ol>
        <div className={styles.explained} data-quiet>
          {build.body.map((text) => (
            <p key={text}>{text}</p>
          ))}
          <dl>
            {build.stack.map((item) => (
              <div key={item.name}>
                <dt>{item.name}</dt>
                <dd>{item.purpose}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
