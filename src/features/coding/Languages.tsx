'use client';

import { useRef, type CSSProperties } from 'react';
import styles from './Languages.module.css';
import { useSeen } from './useSeen';

/** More repositories than this are drawn as one bar instead of single lamps. */
const MANY = 14;

/** One lit field per repository, so that the length of a line can be counted as well as compared. */
export function Languages({
  languages,
  asking,
}: {
  languages: Record<string, number> | undefined;
  asking: boolean;
}) {
  const list = useRef<HTMLUListElement>(null);
  useSeen(list);
  const ranked = Object.entries(languages ?? {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const most = Math.max(ranked[0]?.[1] ?? 1, 1);
  if (!ranked.length && !asking) return null;

  return (
    <section className={styles.languages} aria-labelledby="languages-title">
      <h2 id="languages-title">What the repositories are written in</h2>
      <ul ref={list} role="list" data-waiting={!ranked.length || undefined}>
        {ranked.length
          ? ranked.map(([name, count], line) => (
              <li key={name} style={{ '--line': line } as CSSProperties}>
                <span className={styles.name}>{name}</span>
                <span className={styles.lamps} data-solid={most > MANY || undefined} aria-hidden="true">
                  {most > MANY ? (
                    <i style={{ width: `${(count / most) * 100}%` }} />
                  ) : (
                    Array.from({ length: count }, (_, i) => (
                      <i key={i} style={{ '--lamp': i, width: `${100 / most}%` } as CSSProperties} />
                    ))
                  )}
                </span>
                <span className={styles.count}>
                  {count}
                  <span className="visually-hidden">{count === 1 ? ' repository' : ' repositories'}</span>
                </span>
              </li>
            ))
          : Array.from({ length: 6 }, (_, i) => <li key={i} aria-hidden="true" />)}
      </ul>
      <p>
        {most > MANY ? 'Counted' : 'One lamp for each public repository, counted'} by its main language.
        Repositories without one are left out.
      </p>
    </section>
  );
}
