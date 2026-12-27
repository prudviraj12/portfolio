'use client';

import { useCallback, useRef, useState, type CSSProperties } from 'react';
import { playCue } from '@/audio/player';
import type { Day, Leetcode, Stats } from '@/lib/stats';
import { Calendar } from './Calendar';
import { lastActive } from './city';
import styles from './LeetCode.module.css';
import { Origin, Profile } from './Origin';
import { useSeen } from './useSeen';

const LEVELS = [
  ['easy', 'Easy'],
  ['medium', 'Medium'],
  ['hard', 'Hard'],
] as const;

/** One whole, split into its three levels. The parts grow into place when the visitor gets here. */
function Distribution({ data }: { data: Leetcode | undefined }) {
  const bar = useRef<HTMLDivElement>(null);
  useSeen(bar);
  const sum = data ? data.easy + data.medium + data.hard : 0;
  return (
    <div ref={bar} className={styles.distribution} data-unknown={!sum || undefined}>
      <div className={styles.bar} aria-hidden="true">
        {LEVELS.map(([key]) =>
          sum && !data![key] ? null : (
            <i key={key} data-level={key} style={{ flexGrow: sum ? data![key] / sum : 1 } as CSSProperties} />
          ),
        )}
      </div>
      <dl className={styles.levels}>
        {LEVELS.map(([key, name]) => (
          <div key={key} data-level={key}>
            <dt>{name}</dt>
            {data ? (
              <dd>
                {data[key]}
                {sum ? <small> {Math.round((data[key] / sum) * 100)}%</small> : null}
              </dd>
            ) : (
              <dd className="visually-hidden">Not entered yet</dd>
            )}
          </div>
        ))}
      </dl>
    </div>
  );
}

function Practice({ days }: { days: readonly Day[] }) {
  const [selected, setSelected] = useState(() => lastActive(days));
  const choose = useCallback((index: number) => {
    setSelected(index);
    playCue('tick');
  }, []);
  return (
    <div className={styles.calendar}>
      <Calendar
        days={days}
        unit="submission"
        note="One square for each day, one tower for each week."
        selected={selected}
        onChoose={choose}
      />
    </div>
  );
}

/** Only what the owner entered. Whatever is not known is not mentioned, and certainly not shown as zero. */
export function LeetCode({
  snapshot,
  profile,
}: {
  snapshot: Stats['leetcode'];
  profile: string | undefined;
}) {
  const data = snapshot?.data;
  const more = data
    ? ([
        [
          'Longest streak',
          data.streak == null ? null : `${data.streak} ${data.streak === 1 ? 'day' : 'days'}`,
        ],
        ['Contest rating', data.rating == null ? null : Math.round(data.rating)],
        ['Badges', data.badges?.length ? data.badges.join(', ') : null],
      ] as const)
    : [];
  return (
    <>
      <section id="leetcode" className={styles.leetcode} aria-labelledby="leetcode-title">
        <h2 id="leetcode-title">{data ? `${data.total} solved on LeetCode` : 'LeetCode'}</h2>
        <Distribution data={data} />
        {more.some(([, value]) => value !== null) ? (
          <dl className={styles.more}>
            {more.map(([name, value]) =>
              value === null ? null : (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{value}</dd>
                </div>
              ),
            )}
          </dl>
        ) : null}
        {snapshot ? (
          <Origin {...snapshot} />
        ) : (
          <p className={styles.note}>
            LeetCode keeps these numbers to itself, so they stay dark here until I enter them. My profile has
            them all.
          </p>
        )}
        <Profile href={profile}>LeetCode profile</Profile>
      </section>
      {data?.calendar?.length ? <Practice days={data.calendar} /> : null}
    </>
  );
}
