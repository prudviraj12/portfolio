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
import { along, lengths, toPath } from './route';
import { signals } from './signals';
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
 * One line, three meanings. It starts as the trace of a beating heart, the heart contracts to a drop on it, the lamps
 * of the hall come on behind it, and there it is a waiting line in which one person can not wait: the drop itself.
 */
export function Opening({ project }: { project: Project }) {
  const root = useRef<HTMLElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const heart = useRef<HTMLDivElement>(null);
  const hall = useRef<HTMLDivElement>(null);
  const queue = useRef<HTMLDivElement>(null);
  const trail = useRef<SVGPathElement>(null);
  const [bead, setBead] = useState(false);
  const [moved, setMoved] = useState(false);
  const calm = useStage((state) => state.motion === 'reduced');
  const narrow = useMediaQuery(NARROW);
  const { title, body } = project.problem;

  /** Everything that depends on the size of the window, measured once per resize. */
  const measured = useRef({ step: 0, points: [0, 0], run: [0], dx: 0, dy: 0, shrink: 0.1, x: 0, y: 0 });

  const apply = useCallback(
    (progress: number) => {
      const { step, points, run, dx, dy, shrink, x, y } = measured.current;
      const line = queue.current;
      if (!line || !hall.current || !words.current || !heart.current || !trail.current) return;

      const leave = calm ? 0 : smoothstep(0.02, 0.13, progress);
      words.current.style.opacity = String(1 - leave);
      words.current.style.transform = `translate3d(0, ${(-leave * 56).toFixed(1)}px, 0)`;
      words.current.inert = leave > 0.9;

      const jump = calm ? 1 : easeInOutCubic(progressBetween(progress, 0.57, 0.86));
      const [startX, startY] = [points[0]!, points[1]!];
      const [atX, atY] = along(points, run, jump);
      const [moveX, moveY] = [atX - startX, atY - startY];

      const small = calm ? 0 : easeInOutCubic(progressBetween(progress, 0.04, 0.22));
      const [heartX, heartY] = [dx * small + (calm ? 0 : moveX), dy * small + (calm ? 0 : moveY)];
      heart.current.style.transform = `translate3d(${heartX.toFixed(1)}px, ${heartY.toFixed(1)}px, 0) scale(${lerp(1, shrink, small).toFixed(4)})`;
      setBead(small > 0.42);
      signals.heart = { x: x + heartX, y: y + heartY, home: x, small };

      root.current?.style.setProperty('--flat', (calm ? 0 : smoothstep(0.08, 0.2, progress)).toFixed(3));

      const day = calm ? 1 : smoothstep(0.26, 0.42, progress);
      hall.current.style.setProperty('--day', day.toFixed(3));
      hall.current.style.setProperty('--told', (calm ? 1 : smoothstep(0.38, 0.46, progress)).toFixed(3));
      const ground = hall.current.lastElementChild as HTMLElement;
      if (day > 0.8) ground.dataset.stageCover = 'light';
      else delete ground.dataset.stageCover;
      checkCovers();
      signals.queue.lit = day;
      signals.jump = calm ? 0 : jump;

      const people = line.querySelectorAll<HTMLElement>('[data-person]');
      people.forEach((person, i) => {
        const shown = calm
          ? 1
          : smoothstep(0, 1, progressBetween(progress, 0.32 + i * 0.012, 0.38 + i * 0.012));
        person.style.setProperty('--shown', shown.toFixed(3));
        const makeRoom = i < URGENT ? smoothstep(0.42, 0.96, jump) * step : 0;
        signals.queue.at[i] = (i + 0.5) * step + makeRoom;
        signals.queue.shown[i] = shown;
        if (i !== URGENT) person.style.transform = `translate3d(${makeRoom.toFixed(1)}px, 0, 0)`;
      });
      const urgent = people[URGENT];
      if (urgent) {
        urgent.style.setProperty('--x', `${moveX.toFixed(1)}px`);
        urgent.style.setProperty('--y', `${moveY.toFixed(1)}px`);
        urgent.style.setProperty('--jump', jump.toFixed(3));
        /* The label rests while its owner passes the others. */
        urgent.style.setProperty(
          '--label',
          (
            signals.queue.shown[URGENT]! *
            (1 - smoothstep(0, 0.05, jump) + smoothstep(0.93, 1, jump))
          ).toFixed(3),
        );
        trail.current.style.strokeDashoffset = String(run.at(-1)! * (1 - jump));
      }
      line.style.setProperty('--ghost', String(smoothstep(0.02, 0.2, jump)));
      setMoved(jump > 0.4);
    },
    [calm],
  );

  useScrollProgress('opd-opening', root, { start: 'top top', end: 'bottom bottom', onChange: apply });

  useEffect(() => {
    const measure = (): void => {
      const line = queue.current;
      const path = trail.current;
      const anchor = heart.current;
      const stage = hall.current?.parentElement;
      if (!line || !path || !anchor || !stage) return;
      const width = line.clientWidth;
      const step = width / WAITING.length;
      const from = (URGENT + 0.5) * step;
      const to = 0.5 * step;
      const small = stage.clientWidth < 768;
      const height = clamp(line.offsetTop - (small ? 12 : 48), 70, stage.clientHeight * 0.36);
      const points: number[] = [];
      for (let i = 0; i <= 420; i++) points.push(lerp(from, to, i / 420), -spike(i / 420) * height);
      const run = lengths(points);
      path.setAttribute('d', toPath(points));
      path.style.strokeDasharray = String(run.at(-1));
      signals.trail = { from: line, points, when: run };
      signals.queue.from = line;
      signals.queue.size = small ? 11 : 15;

      /* The heart ends up exactly where the seventh person stands. Offsets ignore the current transform. */
      const x = anchor.offsetLeft + anchor.offsetWidth / 2;
      const y = anchor.offsetTop + anchor.offsetHeight / 2;
      measured.current = {
        step,
        points,
        run,
        x,
        y,
        dx: line.offsetLeft + from - x,
        dy: line.offsetTop - y,
        shrink: (small ? 36 : BEAD) / Math.min(anchor.offsetWidth, anchor.offsetHeight),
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
      <div className={styles.pin} data-pin>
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
        <StageMarker id="opd-line" className={styles.line} />

        <div ref={hall} className={styles.hall} data-copy>
          <StageMarker id="opd-day" className={styles.dawn} />
          <h2 id="problem" className={styles.problem}>
            {title}
          </h2>
          <div
            ref={queue}
            className={styles.queue}
            data-route="line"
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
          {/* What the line shows and what the text says change in the same moment. */}
          <div className={styles.telling} data-moved={moved || undefined}>
            <div>
              <p className={styles.caption} aria-hidden="true">
                In order of arrival
              </p>
              <p>{body[0]}</p>
            </div>
            <div>
              <p className={styles.caption} aria-hidden="true">
                In order of need
              </p>
              {body.slice(1).map((text) => (
                <p key={text}>{text}</p>
              ))}
            </div>
          </div>
          <div className={styles.ground} aria-hidden="true" />
        </div>
        <div ref={heart} className={styles.heart}>
          <StageAnchor
            id="opd-heart"
            theme="opd-triage"
            shape={bead ? 'drop' : 'heart'}
            poster="heart"
            ground={bead || narrow ? 0 : 0.35}
            className={styles.fill}
          />
        </div>
      </div>
    </section>
  );
}
