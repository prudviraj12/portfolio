'use client';

import { useEffect, type ReactNode } from 'react';
import { rememberProject } from '../overview/overviewStore';
import { StageLink, useStageNavigation } from '@/stage/navigation';
import { routeKeyFromPath, STAGE_THEMES } from '@/stage/themes';
import { Silhouette } from '@/components/Silhouette';
import styles from './ProjectFrame.module.css';

interface Neighbour {
  slug: string;
  name: string;
  headline: string;
}

/** Widgets that use the arrow keys themselves. */
const OWNS_ARROWS =
  'input, textarea, select, video, audio, dialog, [contenteditable], [role="slider"], [role="tablist"], [role="radiogroup"], [role="listbox"], [role="menu"], [role="grid"], [role="application"], [data-keys]';

/** The same counter, overview, previous and next on every project, and arrow keys outside interactive parts. */
export function ProjectFrame({
  slug,
  index,
  total,
  previous,
  next,
  children,
}: {
  slug: string;
  index: number;
  total: number;
  previous: Neighbour;
  next: Neighbour;
  children: ReactNode;
}) {
  const { navigate } = useStageNavigation();
  const previousHref = `/projects/${previous.slug}`;
  const nextHref = `/projects/${next.slug}`;

  useEffect(() => rememberProject(slug), [slug]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(OWNS_ARROWS) || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      navigate(event.key === 'ArrowLeft' ? previousHref : nextHref);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, nextHref, previousHref]);

  const nextTheme = STAGE_THEMES[routeKeyFromPath(nextHref)];
  return (
    <>
      <nav className={styles.bar} aria-label="Projects" data-project-bar>
        <StageLink href="/projects" className={styles.overview}>
          All projects
        </StageLink>
        <p className={styles.count} aria-label={`Project ${index + 1} of ${total}`}>
          {index + 1}/{total}
        </p>
        <StageLink
          href={previousHref}
          className={styles.step}
          aria-label={`Previous project: ${previous.name}`}
          title={previous.name}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
            <path
              d="m14.5 5.5-6.5 6.5 6.5 6.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </StageLink>
        <StageLink
          href={nextHref}
          className={styles.step}
          aria-label={`Next project: ${next.name}`}
          title={next.name}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
            <path
              d="m9.5 5.5 6.5 6.5-6.5 6.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </StageLink>
      </nav>

      <article data-project={slug}>{children}</article>

      <nav
        className={styles.end}
        aria-label="More projects"
        style={{ '--light': nextTheme.accent } as React.CSSProperties}
      >
        <StageLink href={nextHref} className={styles.next}>
          <span className={styles.nextText}>
            <span className={styles.nextLabel}>Next project</span>
            <span className={styles.nextName}>{next.name}</span>
            <span className={styles.nextHeadline}>{next.headline}</span>
          </span>
          <Silhouette shape={nextTheme.shape} size="100%" className={styles.nextShape} />
        </StageLink>
        <p className={styles.others}>
          <StageLink href={previousHref}>Previous: {previous.name}</StageLink>
          <StageLink href="/projects">All projects</StageLink>
        </p>
      </nav>
    </>
  );
}
