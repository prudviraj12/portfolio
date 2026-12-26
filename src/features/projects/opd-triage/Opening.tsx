'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Project } from '@/content/schema';
import { clamp, easeInOutCubic, lerp, progressBetween, smoothstep } from '@/lib/math';
import { NARROW, useMediaQuery } from '@/lib/useMediaQuery';
import { checkCovers, getProgress, stageLoop, useScrollProgress } from '@/stage/hooks';
import { StageAnchor } from '@/stage/StageAnchor';
import { StageMarker } from '@/stage/StageMarker';
import { useStage } from '@/stage/store';
import { ProjectLinks } from '../shared/ProjectLinks';
import { URGENT, WAITING } from './simulation';
import { monitorLine } from './trace';
import styles from './Opening.module.css';

const BEAD = 46;

/**
 * The way to the front: a heartbeat, read from right to left. Returns height, 0 to 1, along the way.
 * The one deep dip falls exactly between two people, so the line never runs through their labels.
 */
const spike = (t: number): number => {
  const bump = (centre: number, width: number): number => Math.exp(-(((t - centre) / width) ** 2));
  return (
    0.1 * bump(0.075, 0.026) -
    0.05 * bump(0.162, 0.011) +
    bump(0.203, 0.02) -
    0.25 * bump(0.25, 0.016) +
    0.19 * bump(0.45, 0.055)
  );
};

/**
 * One line, three meanings. It starts as the trace of a beating heart, the heart contracts to a drop on it,
 * the line opens into a white page, and there it is a waiting line in which one person can not wait.
 */
export function Opening({ project }: { project: Project }) {
  const root = useRef<HTMLElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const heart = useRef<HTMLDivElement>(null);
  const desk = useRef<HTMLDivElement>(null);
  const queue = useRef<HTMLDivElement>(null);
  const trail = useRef<SVGPathElement>(null);
  const [bead, setBead] = useState(false);
  const [moved, setMoved] = useState(false);
  const calm = useStage((state) => state.motion === 'reduced');
  const narrow = useMediaQuery(NARROW);

  /** Everything that depends on the size of the window, measured once per resize. */
  const measured = useRef({ step: 0, trailLength: 0, dx: 0, dy: 0, shrink: 0.1 });

  const apply = useCallback(
    (progress: number) => {
      const { step, trailLength, dx, dy, shrink } = measured.current;
      const line = queue.current;
      if (!line || !desk.current || !words.current || !heart.current || !trail.current) return;

      const leave = calm ? 0 : smoothstep(0.02, 0.17, progress);
      words.current.style.opacity = String(1 - leave);
      words.current.style.transform = `translate3d(0, ${(-leave * 56).toFixed(1)}px, 0)`;
      words.current.inert = leave > 0.9;

      const small = calm ? 0 : easeInOutCubic(progressBetween(progress, 0.05, 0.23));
      heart.current.style.transform = `translate3d(${(dx * small).toFixed(1)}px, ${(dy * small).toFixed(1)}px, 0) scale(${lerp(1, shrink, small).toFixed(4)})`;
      setBead(small > 0.42);

      root.current?.style.setProperty('--flat', (calm ? 0 : smoothstep(0.1, 0.22, progress)).toFixed(3));

      const open = calm ? 1 : easeInOutCubic(progressBetween(progress, 0.24, 0.42));
      desk.current.style.setProperty('--open', open.toFixed(4));
      if (open >= 1) desk.current.dataset.stageCover = 'light';
      else delete desk.current.dataset.stageCover;
      checkCovers();

      const jump = calm ? 1 : easeInOutCubic(progressBetween(progress, 0.56, 0.84));
      const people = line.querySelectorAll<HTMLElement>('[data-person]');
      people.forEach((person, i) => {
        const shown = calm
          ? 1
          : smoothstep(0, 1, progressBetween(progress, 0.27 + i * 0.014, 0.33 + i * 0.014));
        person.style.setProperty('--shown', shown.toFixed(3));
        if (i === URGENT) return;
        const makeRoom = i < URGENT ? smoothstep(0.42, 0.96, jump) : 0;
        person.style.transform = `translate3d(${(makeRoom * step).toFixed(1)}px, 0, 0)`;
      });
      const urgent = people[URGENT];
      if (urgent && trailLength > 0) {
        const at = trail.current.getPointAtLength(trailLength * jump);
        const start = trail.current.getPointAtLength(0);
        urgent.style.setProperty('--x', `${(at.x - start.x).toFixed(1)}px`);
        urgent.style.setProperty('--y', `${(at.y - start.y).toFixed(1)}px`);
        urgent.style.setProperty('--jump', jump.toFixed(3));
        /* The label rests while its owner passes the others. */
        urgent.style.setProperty(
          '--label',
          (1 - smoothstep(0, 0.05, jump) + smoothstep(0.93, 1, jump)).toFixed(3),
        );
        trail.current.style.strokeDashoffset = String(trailLength * (1 - jump));
      }
      line.style.setProperty('--ghost', String(smoothstep(0.02, 0.2, jump)));
      setMoved(jump > 0.5);
    },
    [calm],
  );

  useScrollProgress('opd-opening', root, { start: 'top top', end: 'bottom bottom', onChange: apply });

  useEffect(() => {
    const measure = (): void => {
      const line = queue.current;
      const path = trail.current;
      const anchor = heart.current;
      const stage = desk.current?.parentElement;
      if (!line || !path || !anchor || !stage) return;
      const { width } = line.getBoundingClientRect();
      const frame = stage.getBoundingClientRect();
      const step = width / WAITING.length;
      const from = (URGENT + 0.5) * step;
      const to = 0.5 * step;
      const height = clamp(line.offsetTop - (frame.width < 768 ? 12 : 48), 70, frame.height * 0.36);
      const points: string[] = [];
      for (let i = 0; i <= 320; i++) {
        const t = i / 320;
        points.push(`${lerp(from, to, t).toFixed(2)} ${(-spike(t) * height).toFixed(2)}`);
      }
      path.setAttribute('d', `M${points.join('L')}`);
      const trailLength = path.getTotalLength();
      path.style.strokeDasharray = String(trailLength);

      /* The heart ends up exactly where the seventh person will stand. Offsets ignore the current transform. */
      const centreX = anchor.offsetLeft + anchor.offsetWidth / 2;
      const centreY = anchor.offsetTop + anchor.offsetHeight / 2;
      measured.current = {
        step,
        trailLength,
        dx: line.offsetLeft + from - centreX,
        dy: line.offsetTop - centreY,
        shrink: BEAD / Math.min(anchor.offsetWidth, anchor.offsetHeight),
      };
      apply(getProgress('opd-opening'));
      stageLoop.poke();
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (queue.current) observer.observe(queue.current);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [apply]);

  return (
    <section ref={root} className={styles.opening} aria-label="Introduction">
      <div className={styles.pin}>
        <div ref={words} className={styles.words}>
          <div className={styles.title}>
            <p className={styles.kicker}>{project.kicker}</p>
            <h1>{project.name}</h1>
          </div>
          <div className={styles.about}>
            <p className={styles.headline}>{project.headline}</p>
            <p className={styles.role}>{project.role}</p>
            <ProjectLinks project={project} demo />
          </div>
        </div>
        {/* Stands in for the live trace when there is no live 3D. */}
        <svg
          className={styles.still}
          viewBox="0 -1 1000 1.4"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <path d={monitorLine()} />
        </svg>
        <div ref={heart} className={styles.heart}>
          <StageAnchor
            id="opd-heart"
            theme="opd-triage"
            shape={bead ? 'drop' : 'heart'}
            poster="heart"
            ground={bead || narrow ? 0 : 0.7}
            className={styles.fill}
          />
        </div>
        <StageMarker id="opd-line" className={styles.line} />

        <div ref={desk} className={styles.desk}>
          <h2 id="problem" className={styles.problem}>
            {project.problem.title}
          </h2>
          <div
            ref={queue}
            className={styles.queue}
            role="img"
            aria-label="Eight people wait in order of arrival. The seventh has chest pain and is sweating, and moves to the front."
          >
            <svg className={styles.trail} aria-hidden="true" focusable="false">
              <path ref={trail} />
            </svg>
            <i className={styles.ghost} style={{ left: `${((URGENT + 0.5) / WAITING.length) * 100}%` }} />
            {WAITING.map((person, i) => (
              <span
                key={person.time}
                data-person
                className={i === URGENT ? styles.urgent : styles.person}
                style={{ left: `${((i + 0.5) / WAITING.length) * 100}%` }}
              >
                <i />
                <b>{person.time}</b>
                <small>{person.reason}</small>
              </span>
            ))}
          </div>
          <p className={styles.caption} aria-hidden="true" data-moved={moved || undefined}>
            <span>In order of arrival</span>
            <span>In order of need</span>
          </p>
        </div>
      </div>
    </section>
  );
}
