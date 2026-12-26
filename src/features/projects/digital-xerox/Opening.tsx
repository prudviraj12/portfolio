'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Project } from '@/content/schema';
import { smoothstep } from '@/lib/math';
import { getProgress, useScrollProgress } from '@/stage/hooks';
import { StageAnchor } from '@/stage/StageAnchor';
import { StageMarker } from '@/stage/StageMarker';
import { useStage } from '@/stage/store';
import { ProjectLinks } from '../shared/ProjectLinks';
import { machine, OPENING } from './machine';
import styles from './Opening.module.css';

/**
 * A two-ink poster. The metal sheet settles flat, a copier's light passes over it and leaves printed paper behind.
 * From here on the paper travels: the scene turns it over, pulls it across a roller and lays it on the print desk.
 */
export function Opening({ project }: { project: Project }) {
  const root = useRef<HTMLElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const problem = useRef<HTMLDivElement>(null);
  const [flat, setFlat] = useState(false);
  const calm = useStage((state) => state.motion === 'reduced');
  const live = useStage((state) => state.mode === 'webgl');

  const apply = useCallback(
    (value: number) => {
      if (!words.current || !problem.current) return;
      const still = calm || !live;
      const leave = still ? 0 : smoothstep(0.03, 0.2, value);
      words.current.style.setProperty('--leave', leave.toFixed(3));
      words.current.inert = leave > 0.9;
      setFlat(!still && value > 0.12);
      problem.current.style.setProperty('--said', still ? '1' : smoothstep(0.17, 0.33, value).toFixed(3));
    },
    [calm, live],
  );
  useScrollProgress(OPENING.name, root, { start: 'top top', end: 'bottom bottom', onChange: apply });
  useEffect(() => apply(getProgress(OPENING.name)), [apply]);

  return (
    <section ref={root} className={styles.opening} aria-label="Introduction">
      <div className={styles.pin}>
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
          hidden={() => machine.covering}
          className={flat ? `${styles.metal} ${styles.settled}` : styles.metal}
        />
        <StageMarker id="xerox-order" className={styles.order} />
      </div>
    </section>
  );
}
