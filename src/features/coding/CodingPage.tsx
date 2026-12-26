'use client';

import { useEffect, useRef, useState } from 'react';
import type { Contact, SiteCopy } from '@/content/schema';
import type { Stats } from '@/lib/stats';
import { useScrollProgress } from '@/stage/hooks';
import { StageAnchor } from '@/stage/StageAnchor';
import styles from './CodingPage.module.css';
import { GitHub } from './GitHub';
import { Languages } from './Languages';
import { LeetCode } from './LeetCode';
import { Terminal } from './Terminal';

/**
 * Takes over what a later answer knows better. An answer kept somewhere on the way can be older than the page itself,
 * and equal numbers must not build the city a second time.
 */
function fresher<T extends Stats['github'] | Stats['leetcode']>(shown: T, answer: T, young: boolean): T {
  if (!answer || answer.updated === shown?.updated) return shown;
  return young || !shown || answer.updated > shown.updated ? answer : shown;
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
  const [asking, setAsking] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/stats', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        const answer = (await response.json()) as Stats;
        setData((shown) => {
          const young = !answer.at || !shown.at || answer.at >= shown.at;
          return {
            at: young ? answer.at : shown.at,
            github: fresher(shown.github, answer.github, young),
            leetcode: fresher(shown.leetcode, answer.leetcode, young),
          };
        });
        setAsking(false);
      })
      /* What is on the page stays there. It says itself from when it is. */
      .catch(() => {
        if (!controller.signal.aborted) setAsking(false);
      });
    return () => controller.abort();
  }, []);

  const words = useRef<HTMLDivElement>(null);
  useScrollProgress('coding-words', words, { start: 'top bottom', end: 'bottom top' });

  const link = (id: string): string | undefined => contact.links.find((entry) => entry.id === id)?.url;
  const git = data.github?.data;

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <StageAnchor id="coding" theme="coding" ground={0} grab className={styles.sign} />
        <h1>{copy.title}</h1>
        <p>{copy.introduction}</p>
      </header>

      <GitHub snapshot={data.github} asking={asking} profile={link('github')} />

      <div ref={words} className={styles.practice}>
        <Languages languages={git?.languages} asking={asking && !git} />
        <LeetCode snapshot={data.leetcode} profile={link('leetcode')} />
      </div>

      <Terminal
        answers={{
          ...commands,
          contact: contact.email,
          github: link('github') ?? 'No profile linked.',
          leetcode: link('leetcode') ?? 'No profile linked.',
        }}
      />
    </div>
  );
}
