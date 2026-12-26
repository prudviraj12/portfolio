'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Project } from '@/content/schema';
import { clamp } from '@/lib/math';
import { getProgress, stageLoop, useScrollProgress } from '@/stage/hooks';
import { StageMarker } from '@/stage/StageMarker';
import { useStage } from '@/stage/store';
import { cut } from './nucleus';
import styles from './CrossSection.module.css';

/** The way of one question through the drawing. Each number is how far along it the question is after a step. */
const WAY =
  'M20 330 H150 C205 330 212 250 262 250 H300 C330 250 330 292 330 330 C330 372 372 372 372 330 C372 300 420 300 470 330 H640';
const STOPS = [0.09, 0.27, 0.46, 0.68, 1];

/** Where the memories of the first bank sit, and which of them are recalled. */
const GRAINS = Array.from({ length: 26 }, (_, i) => {
  const angle = i * 2.39996;
  const r = 11 + Math.sqrt(i) * 14.5;
  return {
    x: 330 + Math.cos(angle) * r,
    y: 250 + Math.sin(angle) * r,
    recalled: [3, 7, 11, 16, 21].includes(i),
  };
});
/** Scrolling takes over again after this share of the way. */
const RELEASE = 0.1;

/** The core, cut open. Membership is the outer wall, and every agency has a chamber of its own inside. */
export function CrossSection({ build }: { build: Project['build'] }) {
  const root = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  /** Where the page stood when a step was pressed. Until the visitor scrolls on, scrolling does not decide. */
  const pressed = useRef<number | null>(null);
  const [touched, setTouched] = useState(false);
  const calm = useStage((state) => state.motion === 'reduced');
  const last = Math.min(build.flow.length, STOPS.length) - 1;

  const apply = useCallback(
    (value: number) => {
      if (calm) return;
      if (pressed.current !== null && Math.abs(value - pressed.current) < RELEASE) return;
      pressed.current = null;
      setStep(clamp(Math.floor(value * (last + 1.25)), 0, last));
    },
    [calm, last],
  );
  useScrollProgress('freelens-section', root, { start: 'top top', end: 'bottom bottom', onChange: apply });
  const at = calm && !touched ? last : step;
  useEffect(() => {
    cut.step = at;
    stageLoop.poke(1200);
  }, [at]);

  return (
    <section className={styles.build} aria-labelledby="build">
      <div ref={root} className={styles.track} data-zone="section">
        <div className={styles.pin} data-threads="section">
          <div className={styles.drawing}>
            <StageMarker id="freelens-cut" className={styles.place} />
            <i data-nucleus className={styles.nucleus} />
            <svg
              viewBox="0 0 660 660"
              role="img"
              aria-label="The core cut open. The outer wall is membership in PostgreSQL. Inside, each agency has a closed chamber of memory in Hindsight. File storage stands outside, drawn with a dashed line because it is not in use yet."
            >
              <defs>
                <pattern
                  id="freelens-hatch"
                  width="7"
                  height="7"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <path d="M0 0V7" stroke="#6d4fd6" strokeWidth="1.5" />
                </pattern>
                <mask id="freelens-gates">
                  <rect width="660" height="660" fill="#fff" />
                  <rect x="96" y="309" width="80" height="42" fill="#000" />
                  <rect x="506" y="309" width="80" height="42" fill="#000" />
                </mask>
                <radialGradient id="freelens-question">
                  <stop offset="0" stopColor="#c9b4ff" stopOpacity="0.75" />
                  <stop offset="0.35" stopColor="#8b5cff" stopOpacity="0.3" />
                  <stop offset="1" stopColor="#8b5cff" stopOpacity="0" />
                </radialGradient>
              </defs>
              {/* Drawn here for visitors without live 3D. Otherwise the shells and chambers are real objects. */}
              <g className={styles.flat}>
                {/* The outer wall, with a way in and a way out. */}
                <g mask="url(#freelens-gates)">
                  <circle cx="340" cy="330" r="208" className={styles.wall} data-on={at === 1 || undefined} />
                  <circle cx="340" cy="330" r="222" className={styles.line} />
                  <circle cx="340" cy="330" r="194" className={styles.line} />
                </g>
                {/* Two chambers that share nothing but the wall between them. */}
                <circle cx="330" cy="250" r="92" className={styles.chamber} data-on={at === 2 || undefined} />
                <circle cx="372" cy="432" r="74" className={styles.other} />
                {GRAINS.map((grain) => (
                  <circle
                    key={`${grain.x}`}
                    cx={grain.x.toFixed(1)}
                    cy={grain.y.toFixed(1)}
                    r={grain.recalled ? 5 : 3}
                    className={styles.grain}
                    data-recalled={(grain.recalled && at >= 2) || undefined}
                    style={
                      grain.recalled && at >= 3
                        ? {
                            transform: `translate(${(372 - grain.x).toFixed(1)}px, ${(330 - grain.y).toFixed(1)}px)`,
                          }
                        : undefined
                    }
                  />
                ))}
                {Array.from({ length: 12 }, (_, i) => (
                  <circle
                    key={i}
                    cx={(372 + Math.cos(i * 2.4) * (8 + Math.sqrt(i) * 14)).toFixed(1)}
                    cy={(432 + Math.sin(i * 2.4) * (8 + Math.sqrt(i) * 14)).toFixed(1)}
                    r="3"
                    className={styles.distant}
                  />
                ))}
              </g>
              <rect x="505" y="566" width="130" height="64" rx="12" className={styles.planned} />
              <path d={WAY} className={styles.way} />
              <path
                d={WAY}
                className={styles.gone}
                pathLength="1"
                style={{ strokeDashoffset: 1 - (STOPS[at] ?? 1) }}
              />
              <g
                className={styles.dot}
                style={{ offsetPath: `path('${WAY}')`, offsetDistance: `${(STOPS[at] ?? 1) * 100}%` }}
              >
                <circle r="58" fill="url(#freelens-question)" />
                <circle r="9" fill="#fff" data-question />
              </g>
              <g className={styles.names}>
                <text x="340" y="88">
                  Membership, PostgreSQL
                </text>
                <text x="330" y="190">
                  Your agency
                </text>
                <text x="372" y="484">
                  Another agency
                </text>
                <text x="570" y="604">
                  Files, later
                </text>
              </g>
            </svg>
          </div>
          <div className={styles.side} data-quiet>
            <h2 id="build">{build.title}</h2>
            <ol role="list" className={styles.steps}>
              {build.flow.map((entry, i) => (
                <li key={entry.name} data-on={i === at || undefined}>
                  <button
                    type="button"
                    aria-pressed={i === at}
                    onClick={() => {
                      pressed.current = getProgress('freelens-section');
                      setTouched(true);
                      setStep(Math.min(i, last));
                    }}
                  >
                    <strong>{entry.name}</strong>
                    <span>{entry.detail}</span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
      <div className={styles.explained} data-zone="stores">
        <div className={styles.words} data-quiet>
          {build.body.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
        <dl className={styles.stack}>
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
