'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Project } from '@/content/schema';
import { easeInOutCubic, lerp, progressBetween, smoothstep } from '@/lib/math';
import { checkCovers, getProgress, useScrollProgress } from '@/stage/hooks';
import { StageAnchor } from '@/stage/StageAnchor';
import { useStage } from '@/stage/store';
import { ProjectLinks } from '../shared/ProjectLinks';
import styles from './Opening.module.css';

/**
 * A two-ink poster. The metal sheet settles flat, a copier's light passes over it and leaves printed paper,
 * and the paper unfolds twice until it is the page itself.
 */
export function Opening({ project }: { project: Project }) {
  const root = useRef<HTMLElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const problem = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const [flat, setFlat] = useState(false);
  const gone = useRef(false);
  const calm = useStage((state) => state.motion === 'reduced');
  const live = useStage((state) => state.mode === 'webgl');

  const apply = useCallback(
    (value: number) => {
      const place = sheet.current;
      const folded = paper.current;
      if (!root.current || !words.current || !problem.current || !place || !folded) return;
      const still = calm || !live;
      const leave = still ? 0 : smoothstep(0.02, 0.13, value);
      words.current.style.setProperty('--leave', leave.toFixed(3));
      words.current.inert = leave > 0.9;
      setFlat(!still && value > 0.09);

      const said = smoothstep(0.13, 0.22, value) * (1 - smoothstep(0.46, 0.53, value));
      problem.current.style.setProperty('--said', still ? '1' : said.toFixed(3));

      /* The light bar runs down the sheet. Above it there is paper already. */
      const scanned = progressBetween(value, 0.27, 0.42);
      folded.style.setProperty('--scan', scanned.toFixed(4));
      folded.dataset.scanning = String(scanned > 0 && scanned < 1);
      /* Cut the frame around the paper and not the paper itself, or its folds would be pressed flat. */
      const uncovered = (place.offsetHeight + folded.offsetHeight * (2 * scanned - 1)) / 2 + 7;
      place.style.clipPath =
        scanned > 0 && scanned < 1
          ? `inset(-20% -20% ${(place.offsetHeight - uncovered).toFixed(1)}px -20%)`
          : 'none';
      folded.style.visibility = scanned > 0 && !still ? 'visible' : 'hidden';
      gone.current = scanned >= 1;

      const across = easeInOutCubic(progressBetween(value, 0.48, 0.65));
      const down = easeInOutCubic(progressBetween(value, 0.61, 0.785));
      const grow = easeInOutCubic(progressBetween(value, 0.48, 0.785));
      const { innerWidth, innerHeight } = window;
      const box = { width: folded.offsetWidth, height: folded.offsetHeight };
      const cover = Math.max(innerWidth / (box.width * 2), innerHeight / (box.height * 2)) * 1.03;
      const scale = lerp(1, cover, grow);
      const middle = place.offsetLeft + place.offsetWidth / 2;
      const centre = place.offsetTop + place.offsetHeight / 2;
      /* What is open at the moment stays in the middle of its way to the middle of the window. */
      const x = lerp(0, innerWidth / 2 - middle, grow) - (box.width / 2) * across * scale;
      const y = lerp(0, innerHeight / 2 - centre, grow) - (box.height / 2) * down * scale;
      folded.style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
      folded.style.setProperty('--across', `${(-180 * (1 - across)).toFixed(2)}deg`);
      folded.style.setProperty('--down', `${(-180 * (1 - down)).toFixed(2)}deg`);
      folded.style.setProperty('--bend-a', Math.sin(Math.PI * across).toFixed(3));
      folded.style.setProperty('--bend-d', Math.sin(Math.PI * down).toFixed(3));

      const covered = !still && value > 0.786;
      if (covered !== (root.current.dataset.stageCover === 'light')) {
        if (covered) root.current.dataset.stageCover = 'light';
        else delete root.current.dataset.stageCover;
        checkCovers();
      }
    },
    [calm, live],
  );
  useScrollProgress('xerox-opening', root, { start: 'top top', end: 'bottom bottom', onChange: apply });
  useEffect(() => {
    const again = (): void => apply(getProgress('xerox-opening'));
    again();
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  }, [apply]);

  return (
    <section ref={root} className={styles.opening} aria-label="Introduction">
      <div className={styles.pin}>
        <div className={styles.halftone} aria-hidden="true" />
        <div ref={words} className={styles.words}>
          <h1>
            {project.name.split(' ').map((word) => (
              <span key={word}>{word} </span>
            ))}
          </h1>
          <div className={styles.about}>
            <p className={styles.headline}>{project.headline}</p>
            <p className={styles.role}>
              {project.kicker}. <span>{project.role}</span>
            </p>
            <ProjectLinks project={project} demo />
          </div>
        </div>
        <div ref={problem} className={styles.problem}>
          <h2 id="problem">{project.problem.title}</h2>
          {project.problem.body.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
        <StageAnchor
          id="xerox-sheet"
          theme="digital-xerox"
          shape={flat ? 'page' : 'sheet'}
          poster="sheet"
          rotation={flat ? [0, 0, 0] : undefined}
          ground={0}
          hidden={() => gone.current}
          className={flat ? `${styles.metal} ${styles.settled}` : styles.metal}
        />
        <div ref={sheet} className={styles.sheet} aria-hidden="true">
          <div ref={paper} className={styles.paper}>
            <div className={styles.upper}>
              <div className={styles.panel} />
              <div className={styles.flap}>
                <div className={styles.panel} />
                <div className={styles.cover}>
                  <span>Order</span>
                  <span>form</span>
                </div>
              </div>
            </div>
            <div className={styles.lower}>
              <div className={styles.panel} />
              <div className={styles.back} />
              <div className={styles.flap}>
                <div className={styles.panel} />
                <div className={styles.back} />
              </div>
            </div>
            <i className={styles.light} />
          </div>
        </div>
      </div>
    </section>
  );
}
