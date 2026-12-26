'use client';

import { useRef } from 'react';
import type { PortfolioEvent, SiteCopy } from '@/content/schema';
import { formatDateRange } from '@/lib/dates';
import { useScrollProgress } from '@/stage/hooks';
import { StageAnchor } from '@/stage/StageAnchor';
import { StageMarker } from '@/stage/StageMarker';
import { StageLink } from '@/stage/navigation';
import styles from './AchievementsPage.module.css';

export interface AchievementsPageProps {
  events: PortfolioEvent[];
  copy: SiteCopy['achievements'];
  projectNames: Record<string, string>;
}

export function AchievementsPage({ events, copy, projectNames }: AchievementsPageProps) {
  const opening = useRef<HTMLElement>(null);
  useScrollProgress('achievements-opening', opening, { start: 'top top', end: 'bottom bottom' });
  return (
    <>
      <header ref={opening} className={styles.opening}>
        <div className={styles.pin}>
          <div className={styles.words}>
            <h1>{copy.title}</h1>
            <p>{copy.introduction}</p>
          </div>
          <StageAnchor id="achievements" theme="achievements" className={styles.trophy} />
        </div>
      </header>
      <div className={styles.timeline}>
        <StageMarker id="achievements-line" className={styles.line} />
        <ol role="list">
          {events.map((event) => (
            <li key={event.slug} data-event-node={event.slug}>
              <h2>{event.title}</h2>
              {event.startDate ? <p>{formatDateRange(event.startDate, event.endDate)}</p> : null}
              <p>{[event.subtitle, event.venue, ...event.organisers].filter(Boolean).join(' · ')}</p>
              <p>{event.summary}</p>
              {event.project && projectNames[event.project] ? (
                <StageLink href={`/projects/${event.project}`}>{projectNames[event.project]}</StageLink>
              ) : null}
            </li>
          ))}
        </ol>
        <p>{copy.closing}</p>
      </div>
    </>
  );
}
