'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { Project } from '@/content/schema';
import { progressBetween, smoothstep } from '@/lib/math';
import { getProgress, useScrollProgress } from '@/stage/hooks';
import { StageAnchor } from '@/stage/StageAnchor';
import { useStage } from '@/stage/store';
import { ProjectLinks } from '../shared/ProjectLinks';
import styles from './Opening.module.css';

/** Lines from invented chats. One of them is the answer that somebody is looking for. */
const CHATS: readonly { who: string; text: string; found?: true }[] = [
  { who: 'Monday, 10:12', text: 'Can someone send the logo again?' },
  { who: 'In March', text: 'We agreed on the blue one, I think.' },
  { who: 'Last week', text: 'Who has the final contract?' },
  { who: 'Eight months ago', text: 'Two rounds of changes, then we bill.', found: true },
  { who: 'Yesterday', text: 'Ask Kabir, or maybe Meera.' },
  { who: 'In a call', text: 'It is in the old folder.' },
];

/**
 * A title card. The core stands alone in the middle, opens its shells, and threads of light reach out of it into
 * old conversations until one of them has the answer.
 */
export function Opening({ project }: { project: Project }) {
  const root = useRef<HTMLElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const problem = useRef<HTMLDivElement>(null);
  const calm = useStage((state) => state.motion === 'reduced');
  const live = useStage((state) => state.mode === 'webgl');

  const apply = useCallback(
    (value: number) => {
      if (!words.current || !problem.current) return;
      const still = calm || !live;
      const leave = still ? 0 : smoothstep(0.03, 0.2, value);
      words.current.style.setProperty('--leave', leave.toFixed(3));
      words.current.inert = leave > 0.9;
      problem.current.style.setProperty('--there', still ? '1' : smoothstep(0.42, 0.6, value).toFixed(3));
      problem.current.style.setProperty(
        '--found',
        still ? '1' : progressBetween(value, 0.74, 0.86).toFixed(3),
      );
    },
    [calm, live],
  );
  useScrollProgress('freelens-opening', root, { start: 'top top', end: 'bottom bottom', onChange: apply });
  useEffect(() => apply(getProgress('freelens-opening')), [apply]);

  return (
    <section ref={root} className={styles.opening} aria-label="Introduction" data-zone="opening">
      <div className={styles.pin}>
        <StageAnchor id="freelens-core" theme="freelens-ai" ground={0} className={styles.core} />
        <div ref={words} className={styles.words}>
          <p className={styles.kicker}>{project.kicker}</p>
          <h1>
            {project.name}
            {project.alias ? <small>{project.alias}</small> : null}
          </h1>
          <div className={styles.left}>
            <p className={styles.headline}>{project.headline}</p>
            <p className={styles.role}>{project.role}</p>
          </div>
          <ProjectLinks project={project} demo className={styles.links} />
        </div>

        <div ref={problem} className={styles.problem} data-threads="problem">
          <i data-nucleus className={styles.nucleus} />
          {CHATS.map((chat) => (
            <p
              key={chat.text}
              className={styles.chat}
              data-thread
              data-lit={chat.found ? 'found' : undefined}
              aria-hidden="true"
            >
              <small>{chat.who}</small>
              {chat.text}
            </p>
          ))}
          <div className={styles.text} data-quiet>
            <h2 id="problem">{project.problem.title}</h2>
            {project.problem.body.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
