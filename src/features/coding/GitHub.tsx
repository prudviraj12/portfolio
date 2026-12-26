'use client';

import { useCallback, useRef, useState } from 'react';
import { playCue } from '@/audio/player';
import type { Day, Stats } from '@/lib/stats';
import { useScrollProgress } from '@/stage/hooks';
import { StageMarker } from '@/stage/StageMarker';
import { Calendar, EmptyCalendar } from './Calendar';
import { amount, city, lastActive, longDate } from './city';
import { CityControls } from './CityControls';
import styles from './GitHub.module.css';
import { Origin, Profile } from './Origin';

const COUNTED = {
  commits: 'Counted are commits on the main branches of public repositories.',
  contributions: 'Counted is everything GitHub calls a contribution.',
};
const FACTS = ['Public repositories', 'Stars', 'Followers', 'Active days'] as const;

const hover = (index: number | null): void => {
  if (city.getState().hovered !== index) city.setState({ hovered: index });
};

/** Everything GitHub says about a year: a city that can be turned, and a calendar that can be read. */
export function GitHub({
  snapshot,
  asking,
  profile,
}: {
  snapshot: Stats['github'];
  asking: boolean;
  profile: string | undefined;
}) {
  const root = useRef<HTMLElement>(null);
  useScrollProgress('coding-city', root, { start: 'top 82%', end: 'top 6%' });

  const git = snapshot?.data;
  /* When an answer came without a calendar the last known one stands in, and its own date is written below. */
  const year = git?.calendar.length ? git : git?.earlier;
  const days = year?.calendar;
  const counts = year?.counts === 'commits' ? 'commits' : 'contributions';
  const unit = counts === 'commits' ? 'commit' : 'contribution';

  const [chosen, setChosen] = useState<{ days: readonly Day[]; index: number } | null>(null);
  const selected = !days ? 0 : chosen?.days === days ? chosen.index : lastActive(days);
  const choose = useCallback(
    (index: number) => {
      if (days) setChosen({ days, index });
      playCue('tick');
    },
    [days],
  );

  const values = git && [
    git.repositories,
    git.stars,
    git.followers,
    days ? days.filter((day) => day.count).length : null,
  ];

  return (
    <section id="github" ref={root} className={styles.github} aria-labelledby="github-title">
      <div className={styles.view} data-dark={!days || undefined}>
        <StageMarker id="city" className={styles.marker} />
        {days ? <CityControls days={days} unit={unit} selected={selected} onChoose={choose} /> : null}
        <div className={styles.head}>
          <h2 id="github-title">
            <span className="visually-hidden">GitHub: </span>
            {days
              ? `${amount(
                  days.reduce((sum, day) => sum + day.count, 0),
                  unit,
                )} in a year`
              : 'A year on GitHub'}
          </h2>
          {snapshot ? (
            <Origin {...snapshot}>
              {year ? COUNTED[counts] : null}
              {year && year === git?.earlier
                ? ` The calendar is from ${longDate(year.updated.slice(0, 10))}.`
                : null}
            </Origin>
          ) : (
            <p role="status" className={styles.status}>
              {asking
                ? 'Asking GitHub for the latest numbers.'
                : 'GitHub does not answer right now, so the city is dark for the moment. My profile always has the newest numbers.'}
            </p>
          )}
          <Profile href={profile}>GitHub profile</Profile>
        </div>
        <dl className={styles.facts} data-waiting={(!git && asking) || undefined}>
          {FACTS.map((name, i) =>
            values && values[i] === null ? null : (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{values ? values[i] : <span className="visually-hidden">Not known yet</span>}</dd>
              </div>
            ),
          )}
        </dl>
      </div>
      {days ? (
        <Calendar
          days={days}
          unit={unit}
          note="One building and one square for each day, one tower for each week."
          selected={selected}
          onChoose={choose}
          onHover={hover}
        />
      ) : (
        <EmptyCalendar waiting={asking} />
      )}
    </section>
  );
}
