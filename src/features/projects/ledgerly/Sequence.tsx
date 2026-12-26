'use client';

import { useCallback, useRef, type CSSProperties } from 'react';
import type { Project } from '@/content/schema';
import { progressBetween } from '@/lib/math';
import { useScrollProgress } from '@/stage/hooks';
import { useStage } from '@/stage/store';
import styles from './Sequence.module.css';

/** One claim travelling between the four parts. Numbers are columns, in the order of the project's own list. */
const MESSAGES: readonly { from: number; to: number; text: string }[] = [
  { from: 0, to: 1, text: 'A claim arrives with its receipt.' },
  { from: 1, to: 2, text: 'Both are stored before anything is decided.' },
  { from: 1, to: 3, text: 'Please read this receipt.' },
  { from: 3, to: 1, text: 'Pass, or review with a reason.' },
  { from: 1, to: 2, text: 'What was read and what was corrected, side by side.' },
  { from: 0, to: 1, text: 'The manager decides, then finance.' },
  { from: 1, to: 2, text: 'Every decision, with who and why.' },
];

export function Sequence({ build }: { build: Project['build'] }) {
  const list = useRef<HTMLOListElement>(null);
  const calm = useStage((state) => state.motion === 'reduced');
  const parts = build.flow.slice(0, 4);

  const apply = useCallback(
    (value: number) => {
      const rows = list.current?.children;
      if (!rows) return;
      for (let i = 0; i < rows.length; i++) {
        const drawn = calm ? 1 : progressBetween(value * (rows.length + 0.4), i, i + 0.85);
        (rows[i] as HTMLElement).style.setProperty('--drawn', drawn.toFixed(3));
      }
    },
    [calm],
  );
  useScrollProgress('ledgerly-sequence', list, { start: 'top 72%', end: 'bottom 62%', onChange: apply });

  return (
    <section className={styles.build} aria-labelledby="build">
      <h2 id="build">{build.title}</h2>
      <div className={styles.sheet}>
        <ul role="list" className={styles.parts}>
          {parts.map((part) => (
            <li key={part.name}>
              <h3>{part.name}</h3>
              <p>{part.detail}</p>
            </li>
          ))}
        </ul>
        {parts.length === 4 ? (
          <ol ref={list} role="list" className={styles.messages}>
            {MESSAGES.map((message, i) => {
              const left = Math.min(message.from, message.to);
              const span = Math.abs(message.to - message.from);
              return (
                <li
                  key={i}
                  data-back={message.to < message.from || undefined}
                  style={{ '--left': left, '--span': span } as CSSProperties}
                >
                  <span className={styles.route}>
                    {parts[message.from]!.name} to {parts[message.to]!.name}
                  </span>
                  <span className={styles.text}>{message.text}</span>
                  <i aria-hidden="true" />
                </li>
              );
            })}
          </ol>
        ) : null}
      </div>
      <div className={styles.explained}>
        <div>
          {build.body.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
        <dl>
          {build.stack.map((item) => (
            <div key={item.name}>
              <dt>{item.name}</dt>
              <dd>{item.purpose}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
