'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { Project } from '@/content/schema';
import { smoothstep } from '@/lib/math';
import { getProgress, useScrollProgress } from '@/stage/hooks';
import { StageAnchor } from '@/stage/StageAnchor';
import { StageMarker } from '@/stage/StageMarker';
import { useStage } from '@/stage/store';
import { ProjectLinks } from '../shared/ProjectLinks';
import { Photo } from './Photo';
import { SAMPLE_PHOTOS } from './photos';
import { Roll } from './Roll';
import { ARRIVED } from './journey';
import styles from './Opening.module.css';

/**
 * The visitor goes into the phone. Prints fly onto its screen, it turns on its side the way phones do, and its
 * screen grows until it is the window. From then on the page itself is what is on the glass: the same pictures
 * in the same places, now as HTML, and the room behind them is the room that was seen through the screen.
 */
export function Opening({ project }: { project: Project }) {
  const root = useRef<HTMLElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const inside = useRef<HTMLDivElement>(null);
  const calm = useStage((state) => state.motion === 'reduced');
  const live = useStage((state) => state.mode === 'webgl');

  const apply = useCallback(
    (value: number) => {
      if (!words.current || !inside.current) return;
      const still = calm || !live;
      const leave = still ? 0 : smoothstep(0.02, 0.13, value);
      words.current.style.opacity = String(1 - leave);
      words.current.style.transform = `translate3d(0, ${(-leave * 64).toFixed(1)}px, 0)`;
      words.current.inert = leave > 0.9;

      const there = still || value >= ARRIVED;
      inside.current.dataset.there = String(there);
      inside.current.style.setProperty(
        '--settled',
        still ? '1' : smoothstep(ARRIVED, ARRIVED + 0.1, value).toFixed(3),
      );
    },
    [calm, live],
  );
  useScrollProgress('gallery-opening', root, { start: 'top top', end: 'bottom bottom', onChange: apply });
  /* Live 3D may start after the first measurement. */
  useEffect(() => apply(getProgress('gallery-opening')), [apply]);

  /* The slider can be reached with the keyboard at any time. Then the journey is simply over. */
  const arrive = (): void => {
    if (!root.current || inside.current?.dataset.there !== 'false') return;
    const { top, height } = root.current.getBoundingClientRect();
    window.scrollTo({
      top: window.scrollY + top + (height - window.innerHeight) * 0.94,
      behavior: 'instant',
    });
  };

  return (
    <section ref={root} className={styles.opening} aria-label="Introduction">
      <div className={styles.pin}>
        <div ref={words} className={styles.words}>
          <p className={styles.kicker}>{project.kicker}</p>
          <h1>{project.name}</h1>
          <p className={styles.headline}>{project.headline}</p>
          <p className={styles.role}>{project.role}</p>
          <ProjectLinks project={project} demo />
        </div>
        <StageAnchor id="gallery-phone" theme="gallery-organizer" ground={0} className={styles.phone} />
        {/* Loose prints for visitors without live 3D. */}
        <div className={styles.loose} aria-hidden="true">
          {SAMPLE_PHOTOS.slice(0, 7).map((photo) => (
            <Photo key={photo.id} photo={photo} silent />
          ))}
        </div>
        <div ref={inside} className={styles.inside} data-there="false" onFocus={arrive}>
          <StageMarker id="gallery-room" className={styles.room} />
          <Roll title={project.problem.title} />
        </div>
      </div>
    </section>
  );
}
