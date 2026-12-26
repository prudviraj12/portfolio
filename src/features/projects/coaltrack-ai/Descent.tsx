'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { Project } from '@/content/schema';
import { easeInOutCubic, progressBetween, smoothstep } from '@/lib/math';
import { NARROW, useMediaQuery } from '@/lib/useMediaQuery';
import { getProgress, useScrollProgress } from '@/stage/hooks';
import { StageAnchor } from '@/stage/StageAnchor';
import { useStage } from '@/stage/store';
import { ProjectLinks } from '../shared/ProjectLinks';
import { currentView, WORN } from './journey';
import { mineFor, SHAFT, toWindow } from './mine';
import styles from './Descent.module.css';

const TICKS = Array.from({ length: 23 }, (_, i) => i * 10);

/**
 * It is dark. The helmet comes closer and passes over the visitor's head, and from then on the lamp is theirs.
 * The ride goes down beside the shaft, through soil, sandstone and coal, past four working levels.
 */
export function Descent({ project }: { project: Project }) {
  const root = useRef<HTMLElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const about = useRef<HTMLDivElement>(null);
  const helmet = useRef<HTMLDivElement>(null);
  const problem = useRef<HTMLDivElement>(null);
  const scale = useRef<HTMLDivElement>(null);
  const sign = useRef<HTMLParagraphElement>(null);
  const narrow = useMediaQuery(NARROW);
  const mine = useMemo(() => mineFor(narrow), [narrow]);
  const calm = useStage((state) => state.motion === 'reduced');
  const live = useStage((state) => state.mode === 'webgl');

  const apply = useCallback(
    (value: number) => {
      if (!words.current || !helmet.current || !problem.current || !scale.current || !sign.current) return;
      const still = calm || !live;
      const leave = still ? 0 : smoothstep(0.01, 0.1, value);
      words.current.style.setProperty('--leave', leave.toFixed(3));
      words.current.inert = leave > 0.9;
      if (about.current) about.current.dataset.said = (1 - leave).toFixed(3);
      if (still) {
        problem.current.dataset.said = '1';
        return;
      }
      /* Closer and up: the brim goes over the top of the window, as if somebody put the helmet on. */
      const near = easeInOutCubic(progressBetween(value, 0.02, WORN));
      /* Once it is on, only the ride matters. */
      const gone = smoothstep(WORN, WORN + 0.12, value) * 70;
      helmet.current.style.transform = `translate3d(0, ${(-near * 118 - gone).toFixed(1)}svh, 0) scale(${(5.4 ** near).toFixed(3)})`;

      const said = smoothstep(0.44, 0.52, value) * (1 - smoothstep(0.76, 0.83, value));
      problem.current.style.setProperty('--said', said.toFixed(3));
      problem.current.dataset.said = said.toFixed(3);

      const { innerWidth: width, innerHeight: height } = window;
      const view = currentView(mine, false, width, height);
      const top = toWindow(view, SHAFT, 0, width, height).y;
      const shown = smoothstep(WORN + 0.03, WORN + 0.08, value) * (1 - smoothstep(0.93, 0.985, value));
      scale.current.style.transform = `translate3d(0, ${top.toFixed(1)}px, 0)`;
      scale.current.style.setProperty('--metre', `${view.scale.toFixed(3)}px`);
      /* On a phone the text needs the whole width. */
      scale.current.style.opacity = (narrow ? shown * (1 - said) : shown).toFixed(3);
      const at = toWindow(view, SHAFT + 20, -21, width, height);
      sign.current.style.transform = `translate3d(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px, 0)`;
      sign.current.style.opacity = shown.toFixed(3);
    },
    [calm, live, mine, narrow],
  );
  useScrollProgress('coal-descent', root, { start: 'top top', end: 'bottom bottom', onChange: apply });
  useEffect(() => {
    const again = (): void => apply(getProgress('coal-descent'));
    again();
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  }, [apply]);

  return (
    <section ref={root} className={styles.descent} aria-label="Introduction">
      <div className={styles.pin}>
        <div ref={helmet} className={styles.helmet}>
          {/* It looks at the wall that it lights. */}
          <StageAnchor
            id="coal-helmet"
            theme="coaltrack-ai"
            rotation={[0.1, 1.22, 0]}
            ground={0}
            className={styles.fill}
          />
        </div>
        <div ref={words} className={styles.words}>
          <h1>{project.name}</h1>
          <div ref={about} className={styles.about} data-quiet data-said="1">
            <p className={styles.headline}>{project.headline}</p>
            <p className={styles.role}>
              {project.kicker}. <span>{project.role}</span>
            </p>
            <ProjectLinks project={project} demo />
          </div>
        </div>

        <div ref={scale} className={styles.scale} aria-hidden="true">
          {TICKS.map((depth) => {
            const level = mine.levels.find((entry) => entry.depth === depth);
            return (
              <span
                key={depth}
                data-level={level ? '' : undefined}
                style={{ '--depth': depth } as React.CSSProperties}
              >
                {level || depth === 0 ? (depth ? `${depth} m` : 'Surface') : null}
              </span>
            );
          })}
        </div>
        <p ref={sign} className={styles.sign}>
          Simulation
          <small>An invented mine</small>
        </p>

        <div ref={problem} className={styles.problem} data-quiet data-said="0">
          <h2 id="problem">{project.problem.title}</h2>
          {project.problem.body.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
      </div>
    </section>
  );
}
