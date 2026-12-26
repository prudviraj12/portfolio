import type { PortfolioEvent, SiteCopy } from '@/content/schema';
import styles from '@/components/ui/prose.module.css';
import { formatDateRange } from '@/lib/dates';
import { StageAnchor } from '@/stage/StageAnchor';
import { StageLink } from '@/stage/navigation';

export interface AchievementsPageProps {
  events: PortfolioEvent[];
  copy: SiteCopy['achievements'];
  projectNames: Record<string, string>;
}

export function AchievementsPage({ events, copy, projectNames }: AchievementsPageProps) {
  return (
    <>
      <header className={styles.hero}>
        <div>
          <h1>{copy.title}</h1>
          <p>{copy.introduction}</p>
        </div>
        <StageAnchor id="achievements" theme="achievements" className={styles.form} />
      </header>
      <div className={styles.body}>
        <ol role="list">
          {events.map((event) => (
            <li key={event.slug}>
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
