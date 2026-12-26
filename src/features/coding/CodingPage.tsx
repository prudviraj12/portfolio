'use client';

import { useEffect, useState } from 'react';
import type { Contact, SiteCopy } from '@/content/schema';
import type { Stats } from '@/lib/stats';
import { StageAnchor } from '@/stage/StageAnchor';
import { longDate } from './city';
import styles from './CodingPage.module.css';
import { Terminal } from './Terminal';
import { Year } from './Year';

const times = (count: number, one: string, many = `${one}s`): string =>
  `${count} ${count === 1 ? one : many}`;

/** Where numbers come from and how old they are. Never left out. */
function Origin({
  snapshot,
  what,
}: {
  snapshot: NonNullable<Stats['github'] | Stats['leetcode']>;
  what: string;
}) {
  const { updated, origin, stale } = snapshot;
  return (
    <p className={styles.origin}>
      {what} {origin === 'api' ? 'Read from GitHub’s public API' : 'Entered by me'} on{' '}
      <time dateTime={updated}>
        {longDate(updated.slice(0, 10))}, {updated.slice(11, 16)} UTC
      </time>
      .{stale ? ' GitHub could not be reached since, so this is the saved copy.' : null}
    </p>
  );
}

export function CodingPage({
  copy,
  contact,
  stats,
  commands,
}: {
  copy: SiteCopy['coding'];
  contact: Contact;
  stats: Stats;
  commands: Record<string, string>;
}) {
  const [data, setData] = useState(stats);
  const [state, setState] = useState<'asking' | 'done' | 'failed'>('asking');
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/stats', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        setData((await response.json()) as Stats);
        setState('done');
      })
      .catch(() => {
        if (!controller.signal.aborted) setState('failed');
      });
    return () => controller.abort();
  }, []);

  const git = data.github?.data;
  const leet = data.leetcode?.data;
  const link = (id: string): string | undefined => contact.links.find((entry) => entry.id === id)?.url;
  const languages = Object.entries(git?.languages ?? {}).sort((a, b) => b[1] - a[1]);
  const most = languages[0]?.[1] ?? 1;
  const unit = git?.counts === 'commits' ? 'commit' : 'contribution';

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <StageAnchor id="coding" theme="coding" ground={0.3} className={styles.sign} />
        <h1>{copy.title}</h1>
        <p>{copy.introduction}</p>
      </header>

      <section id="github" className={styles.github} aria-labelledby="github-title">
        <h2 id="github-title" className="visually-hidden">
          GitHub
        </h2>
        {git?.calendar.length ? (
          <Year key={git.calendar.at(-1)!.date} days={git.calendar} unit={unit} city />
        ) : null}
        {git && data.github ? (
          <div className={styles.facts}>
            <p className={styles.numbers}>
              {times(git.repositories, 'public repository', 'public repositories')}.{' '}
              {git.commits != null ? `${times(git.commits, 'public commit')} in a year. ` : null}
              {times(git.stars, 'star')}. {times(git.followers, 'follower')}.
            </p>
            <Origin
              snapshot={data.github}
              what={
                git.counts === 'commits'
                  ? 'Commits on the main branches of public repositories.'
                  : 'Contributions as GitHub counts them.'
              }
            />
            {git.calendar.length ? null : <p>GitHub did not send the calendar, so there is no city today.</p>}
          </div>
        ) : (
          <p role="status" className={styles.numbers}>
            {state === 'asking'
              ? 'Asking GitHub.'
              : 'GitHub does not answer right now, and there is no saved copy.'}
          </p>
        )}

        {languages.length ? (
          <div className={styles.languages}>
            <h3>What the repositories are written in</h3>
            <ul role="list">
              {languages.map(([name, count]) => (
                <li key={name} style={{ '--share': Math.sqrt(count / most) } as React.CSSProperties}>
                  {name} <small>{count}</small>
                </li>
              ))}
            </ul>
            <p>
              Counted by the main language of each public repository. Repositories without one are left out.
            </p>
          </div>
        ) : null}
        {link('github') ? (
          <a href={link('github')} target="_blank" rel="noopener" className={styles.profile}>
            GitHub profile<span className="visually-hidden"> (opens in a new tab)</span>
          </a>
        ) : null}
      </section>

      <section id="leetcode" className={styles.leetcode} aria-labelledby="leetcode-title">
        <h2 id="leetcode-title">LeetCode</h2>
        <div>
          {leet && data.leetcode ? (
            <>
              <p className={styles.numbers}>{leet.total} solved</p>
              <dl className={styles.levels}>
                {(
                  [
                    ['Easy', leet.easy],
                    ['Medium', leet.medium],
                    ['Hard', leet.hard],
                    ['Longest streak', leet.streak == null ? null : times(leet.streak, 'day')],
                    ['Contest rating', leet.rating ?? null],
                    ['Badges', leet.badges?.length ? leet.badges.join(', ') : null],
                  ] as const
                ).map(([name, value]) =>
                  value === null ? null : (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd>{value}</dd>
                    </div>
                  ),
                )}
              </dl>
              <Origin snapshot={data.leetcode} what="" />
              {leet.calendar?.length ? <Year days={leet.calendar} unit="submission" /> : null}
            </>
          ) : (
            <p className={styles.numbers}>
              LeetCode has no public interface for this, so my numbers stay on my profile until I enter them
              here.
            </p>
          )}
          {link('leetcode') ? (
            <a href={link('leetcode')} target="_blank" rel="noopener" className={styles.profile}>
              LeetCode profile<span className="visually-hidden"> (opens in a new tab)</span>
            </a>
          ) : null}
        </div>
      </section>

      <section id="terminal" className={styles.shell} aria-labelledby="terminal-title">
        <h2 id="terminal-title">Terminal</h2>
        <p>A simulation with a fixed list of commands. Nothing you type leaves this page.</p>
        <Terminal
          answers={{
            ...commands,
            contact: contact.email,
            github: link('github') ?? 'No profile linked.',
            leetcode: link('leetcode') ?? 'No profile linked.',
          }}
        />
      </section>
    </div>
  );
}
