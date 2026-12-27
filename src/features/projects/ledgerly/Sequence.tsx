'use client';

import { useCallback, useEffect, useRef, type CSSProperties } from 'react';
import type { Project } from '@/content/schema';
import { lerp, progressBetween, smoothstep } from '@/lib/math';
import { COMPACT, useMediaQuery } from '@/lib/useMediaQuery';
import { getProgress, useScrollProgress } from '@/stage/hooks';
import { StageAnchor } from '@/stage/StageAnchor';
import { StageMarker } from '@/stage/StageMarker';
import { useStage } from '@/stage/store';
import { desk } from './desk';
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
/** Share of a row during which the coin writes. In the rest it hops to where the next line starts. */
const WRITING = 0.72;

/**
 * The record of one claim, printed on office paper. The coin rolls along its lines and writes them, always from the
 * part that sends to the part that receives.
 */
export function Sequence({ build }: { build: Project['build'] }) {
  const paper = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const pen = useRef<HTMLDivElement>(null);
  const calm = useStage((state) => state.motion === 'reduced');
  const compact = useMediaQuery(COMPACT);
  const parts = build.flow.slice(0, 4);

  const apply = useCallback(() => {
    const rows = list.current?.children as HTMLCollectionOf<HTMLElement> | undefined;
    const frame = paper.current;
    if (!rows?.length || !frame) return;
    const at = calm ? rows.length : getProgress('ledgerly-sequence') * rows.length;
    for (let i = 0; i < rows.length; i++) {
      const drawn = progressBetween(at, i, i + WRITING);
      desk.drawn[i] = drawn;
      rows[i]!.style.setProperty('--drawn', drawn.toFixed(3));
    }

    /* The coin stands at the tip of the line that is being written. */
    const place = pen.current;
    if (!place) return;
    const i = Math.min(Math.floor(at), rows.length - 1);
    const row = rows[i]!;
    const next = rows[Math.min(i + 1, rows.length - 1)]!;
    const span = (element: HTMLElement): readonly [number, number] => {
      const from = element.offsetLeft;
      const to = from + element.offsetWidth;
      return 'back' in element.dataset ? [to, from] : [from, to];
    };
    const [from, to] = span(row);
    const [start] = span(next);
    const hop = smoothstep(WRITING, 1, at - i);
    const x = lerp(lerp(from, to, desk.drawn[i]!), i === rows.length - 1 ? to : start, hop);
    const line = (element: HTMLElement): number => element.offsetTop + element.offsetHeight - LINE;
    const y = lerp(line(row), line(next), hop) - Math.sin(hop * Math.PI) * 26;
    place.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    desk.roll[2] = -x / (place.offsetWidth * 0.46);
  }, [calm]);

  useScrollProgress('ledgerly-sequence', list, { start: 'top 74%', end: 'bottom 66%', onChange: apply });
  useEffect(() => {
    apply();
    const observer = new ResizeObserver(apply);
    if (paper.current) observer.observe(paper.current);
    return () => {
      observer.disconnect();
      desk.drawn.length = 0;
    };
  }, [apply, compact]);

  return (
    <section className={styles.build} aria-labelledby="build" data-place="build">
      <h2 id="build" data-hush>
        {build.title}
      </h2>
      <div
        ref={paper}
        className={styles.sheet}
        data-receipt="record"
        data-print={compact ? 'list' : 'columns'}
      >
        <ul role="list" className={styles.parts}>
          {parts.map((part) => (
            <li key={part.name}>
              <h3 data-ink>{part.name}</h3>
              <p data-ink>{part.detail}</p>
            </li>
          ))}
        </ul>
        {parts.length === 4 ? (
          <ol ref={list} role="list" className={styles.messages} data-rows>
            {MESSAGES.map((message, i) => {
              const left = Math.min(message.from, message.to);
              const span = Math.abs(message.to - message.from);
              return (
                <li
                  key={i}
                  data-line
                  data-back={message.to < message.from || undefined}
                  style={{ '--left': left, '--span': span } as CSSProperties}
                >
                  <span className={styles.route} data-ink={compact || undefined}>
                    {parts[message.from]!.name} to {parts[message.to]!.name}
                  </span>
                  <span className={styles.text} data-ink>
                    {message.text}
                  </span>
                  <i aria-hidden="true" />
                </li>
              );
            })}
          </ol>
        ) : null}
        {parts.length === 4 && !compact ? (
          <div ref={pen} className={styles.pen}>
            <StageMarker id="ledgerly-pen" className={styles.fill} />
            <StageAnchor
              id="ledgerly-coin-pen"
              theme="ledgerly"
              shape="coin"
              poster={false}
              rotation={desk.roll}
              ground={0}
              priority={0.4}
              className={styles.fill}
            />
          </div>
        ) : null}
      </div>
      <div className={styles.explained}>
        <div data-hush>
          {build.body.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
        <dl data-hush>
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

/** Height of a written line above the lower edge of its row, in CSS pixels. The same number is in the stylesheet. */
const LINE = 14;
