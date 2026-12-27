'use client';

import { useCallback, useRef, type ReactNode } from 'react';
import type { Project } from '@/content/schema';
import { clamp, easeInOutCubic, lerp } from '@/lib/math';
import { NARROW, useMediaQuery } from '@/lib/useMediaQuery';
import { useScrollProgress } from '@/stage/hooks';
import { StageMarker } from '@/stage/StageMarker';
import { useStage } from '@/stage/store';
import { machine } from './machine';
import styles from './Leaflet.module.css';

/** Two inks and simple shapes, one for each step in the project's own order. */
const PICTURES: ReactNode[] = [
  <g key="desk">
    <path className={styles.black} d="M18 92h74v78H18z" />
    <path className={styles.blue} d="M10 62h90l-8 34H18z" />
    <path className={styles.open} d="M116 96h66v72h-66zM108 66h82l-7 30h-68z" />
  </g>,
  <g key="upload">
    <path className={styles.blue} d="M20 128a80 60 0 0 0 160 0z" />
    <path className={styles.black} d="M66 18h48l22 22v72H66z" />
    <path className={styles.paper} d="M96 92V50m-17 17 17-17 17 17" />
  </g>,
  <g key="count">
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <path key={i} className={i % 2 ? styles.black : styles.blue} d={`M20 ${156 - i * 22}h104v14H20z`} />
    ))}
    <circle className={styles.black} cx="150" cy="76" r="34" />
    <path className={styles.paper} d="M138 60h24M138 72h24M140 60c24 0 24 24 0 24l18 16" />
  </g>,
  <g key="queue">
    {[0, 1, 2, 3].map((i) => (
      <path
        key={i}
        className={i === 3 ? styles.blue : styles.black}
        d={`M${14 + i * 46} ${54 + (3 - i) * 0}h34v24a8 8 0 0 0 0 16v44h-34V94a8 8 0 0 0 0-16z`}
      />
    ))}
  </g>,
  <g key="print">
    <path className={styles.black} d="M16 62h168v66H16z" />
    <path className={styles.blue} d="M48 20h104v42H48z" />
    <path className={styles.open} d="M48 106h104v74H48z" />
    {[0, 1, 2].flatMap((row) =>
      [0, 1, 2, 3, 4, 5].map((column) => (
        <circle
          key={`${row}-${column}`}
          className={styles.black}
          cx={62 + column * 15.5}
          cy={134 + row * 15}
          r={1.8 + column * 0.95}
        />
      )),
    )}
  </g>,
  <g key="collect">
    <path className={styles.black} d="M18 60h70l8 12-8 12 8 12-8 12 8 12-8 12H18z" />
    <path
      className={styles.blue}
      d="M104 52h76v72h-76l8-12-8-12 8-12-8-12 8-12z"
      transform="rotate(4 140 88)"
    />
    <path className={styles.open} d="M14 160h172" />
  </g>,
];

/** How many pages have passed the light after this share of the way. The scene moves them by the same rule. */
export const counted = (progress: number, pages: number): number =>
  clamp(Math.floor((progress - 0.5) * 6.4 + (pages - 1) / 2) + 1, 0, pages);

/** The way of an order, printed on a leaflet of six panels that unfolds while it is scrolled into view. */
export function Leaflet({ build }: { build: Project['build'] }) {
  const section = useRef<HTMLElement>(null);
  const gate = useRef<HTMLDivElement>(null);
  const tally = useRef<HTMLSpanElement>(null);
  const root = useRef<HTMLOListElement>(null);
  const calm = useStage((state) => state.motion === 'reduced');
  const narrow = useMediaQuery(NARROW);

  const apply = useCallback(
    (value: number) => {
      const list = root.current;
      if (!list) return;
      const panels = [...list.children] as HTMLElement[];
      const open = calm || narrow ? 1 : easeInOutCubic(value);
      /* It never lies completely flat. Paper remembers its folds. */
      const angle = narrow ? 0 : lerp(76, 9, open);
      const kept = Math.cos((angle * Math.PI) / 180);
      const centre = (panels.length / 2) * (1 - kept) * 100;
      panels.forEach((panel, i) => {
        const back = i % 2 === 1;
        const shift = (i + (back ? 1 : 0)) * (kept - 1) * 100 + centre;
        panel.style.transformOrigin = back ? '100% 50%' : '0 50%';
        panel.style.transform = narrow
          ? ''
          : `translate3d(${shift.toFixed(2)}%, 0, 0) rotateY(${((back ? -1 : 1) * angle).toFixed(2)}deg)`;
        panel.style.setProperty('--shade', ((angle / 90) * (back ? 0.12 : 0.62)).toFixed(3));
      });
    },
    [calm, narrow],
  );
  useScrollProgress('xerox-leaflet', root, { start: 'top 92%', end: 'top 28%', onChange: apply });

  useScrollProgress('xerox-built', section, { start: 'top bottom', end: 'top top' });
  useScrollProgress('xerox-count', gate, {
    onChange: (value) => {
      if (tally.current) tally.current.textContent = String(counted(calm ? 1 : value, machine.pages));
    },
  });

  return (
    <section ref={section} className={styles.build} aria-labelledby="build">
      <div className={styles.count}>
        <div className={styles.explained}>
          <h2 id="build">{build.title}</h2>
          {build.body.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
        <div ref={gate} className={styles.gate} aria-hidden="true">
          <StageMarker id="xerox-count" className={styles.pages} />
          <p>
            <span ref={tally}>0</span> pages of your document counted
          </p>
        </div>
      </div>
      <ol ref={root} role="list" className={styles.leaflet}>
        {build.flow.map((step, i) => (
          <li key={step.name}>
            {PICTURES[i] ? (
              <svg viewBox="0 0 200 200" aria-hidden="true" focusable="false">
                {PICTURES[i]}
              </svg>
            ) : null}
            <h3>{step.name}</h3>
            <p>{step.detail}</p>
          </li>
        ))}
      </ol>
      {build.stack.length ? (
        <dl className={styles.stack}>
          {build.stack.map((item) => (
            <div key={item.name}>
              <dt>{item.name}</dt>
              <dd>{item.purpose}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </section>
  );
}
