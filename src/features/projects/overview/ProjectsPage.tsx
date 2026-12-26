'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { SiteCopy } from '@/content/schema';
import { Silhouette } from '@/components/Silhouette';
import { StageAnchor } from '@/stage/StageAnchor';
import { StageLink } from '@/stage/navigation';
import { stageState, useStage } from '@/stage/store';
import { STAGE_THEMES, type ProjectKey } from '@/stage/themes';
import { isProjectKey, rememberedProject, rememberProject, useOverview } from './overviewStore';
import styles from './ProjectsPage.module.css';

export interface OverviewProject {
  slug: string;
  name: string;
  alias: string | null;
  kicker: string;
  headline: string;
  summary: string;
  role: string;
  stack: string[];
  repository: string | null;
}

const themeOf = (slug: string) => STAGE_THEMES[isProjectKey(slug) ? slug : 'projects'];

export function ProjectsPage({
  copy,
  projects,
}: {
  copy: SiteCopy['projects'];
  projects: OverviewProject[];
}) {
  const track = useRef<HTMLUListElement>(null);
  const [selected, setSelected] = useState(projects[0]?.slug ?? '');
  const phase = useOverview((state) => state.phase);
  const live = useStage((state) => state.mode === 'webgl');
  const project = projects.find((item) => item.slug === selected) ?? projects[0];

  /* Decide how the formation begins, before the first frame of this page. */
  useLayoutEffect(() => {
    /* The stage may or may not have heard about this page yet. */
    const { route, cameFrom } = stageState();
    const previous = route === 'projects' ? cameFrom : route;
    const from = isProjectKey(previous) ? previous : null;
    const remembered = from ?? rememberedProject();
    const restore = projects.some((item) => item.slug === remembered)
      ? remembered!
      : (projects[0]?.slug ?? '');
    const calm = stageState().motion === 'reduced';
    useOverview.setState({
      phase: from || calm ? 'open' : 'cube',
      from,
      selected: isProjectKey(restore) ? restore : null,
    });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the remembered project is only known in the browser
    setSelected(restore);
    track.current
      ?.querySelector(`[data-cell="${restore}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' });
    return () => {
      useOverview.setState({ phase: 'cube', from: null, selected: null });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per visit
  }, []);

  /* On a slow connection, or if the scene cannot start, the page must not wait for the cube to open. */
  useEffect(() => {
    const giveUp = (): void => {
      if (useOverview.getState().phase === 'cube') useOverview.setState({ phase: 'open' });
    };
    const slow = window.setTimeout(() => {
      if (stageState().mode !== 'webgl') giveUp();
    }, 1500);
    const failed = window.setTimeout(giveUp, 5000);
    return () => {
      window.clearTimeout(slow);
      window.clearTimeout(failed);
    };
  }, []);

  const select = useCallback((slug: string) => {
    setSelected(slug);
    useOverview.setState({ selected: isProjectKey(slug) ? slug : null });
  }, []);

  const go = useCallback(
    (step: number, focus: boolean) => {
      const index = projects.findIndex((item) => item.slug === selected);
      const next = projects[(index + step + projects.length) % projects.length];
      if (!next) return;
      select(next.slug);
      const cell = track.current?.querySelector<HTMLElement>(`[data-cell="${next.slug}"]`);
      cell?.scrollIntoView({
        block: 'nearest',
        inline: 'center',
        behavior: stageState().motion === 'reduced' ? 'instant' : 'smooth',
      });
      if (focus) cell?.querySelector('a')?.focus({ preventScroll: true });
    },
    [projects, select, selected],
  );

  /* The narrow layout is a native swipe carousel. Whatever is nearest to the middle is selected. */
  useEffect(() => {
    const node = track.current;
    if (!node) return;
    let frame = 0;
    const settle = (): void => {
      frame = 0;
      if (node.scrollWidth <= node.clientWidth + 4) return;
      const middle = node.getBoundingClientRect().left + node.clientWidth / 2;
      let best: string | null = null;
      let distance = Infinity;
      for (const cell of node.querySelectorAll<HTMLElement>('[data-cell]')) {
        const box = cell.getBoundingClientRect();
        const gap = Math.abs(box.left + box.width / 2 - middle);
        if (gap < distance) {
          distance = gap;
          best = cell.dataset.cell ?? null;
        }
      }
      if (best) select(best);
    };
    const onScroll = (): void => {
      frame ||= requestAnimationFrame(settle);
    };
    node.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      node.removeEventListener('scroll', onScroll);
    };
  }, [select]);

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') go(1, true);
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') go(-1, true);
    else return;
    event.preventDefault();
  };

  if (!project)
    return (
      <section style={{ padding: '20vh var(--gutter)' }}>
        <h1>Projects</h1>
        <p>No projects are published right now.</p>
        <StageLink href="/">Back home</StageLink>
      </section>
    );
  const theme = themeOf(project.slug);
  const index = projects.indexOf(project);

  return (
    <div className={styles.page}>
      <section className={styles.overview} aria-labelledby="projects-title">
        <header className={styles.heading}>
          <h1 id="projects-title">{copy.title}</h1>
          <p>{copy.introduction}</p>
        </header>

        <div className={styles.cube}>
          {phase === 'open' && live ? null : (
            <StageAnchor id="projects-cube" theme="projects" poster={false} className={styles.fill} />
          )}
        </div>

        <ul
          role="list"
          ref={track}
          className={styles.net}
          aria-label="Projects"
          onKeyDown={onKeyDown}
          data-phase={phase}
        >
          {projects.map((item, position) => {
            const itemTheme = themeOf(item.slug);
            const current = item.slug === project.slug;
            return (
              <li key={item.slug} className={styles.cell} data-cell={item.slug} data-position={position}>
                <StageLink
                  href={`/projects/${item.slug}`}
                  className={styles.plate}
                  data-selected={current || undefined}
                  style={{ '--light': itemTheme.accent } as React.CSSProperties}
                  onPointerEnter={(event) => event.pointerType !== 'touch' && select(item.slug)}
                  onFocus={() => select(item.slug)}
                  onClick={() => rememberProject(item.slug)}
                >
                  <span className={styles.face} data-plate-face={item.slug}>
                    <Silhouette shape={itemTheme.shape} size="52%" className={styles.symbol} />
                    {current && phase === 'open' && isProjectKey(item.slug) ? (
                      <StageAnchor
                        id={`form-${item.slug}`}
                        theme={item.slug}
                        ground={0}
                        poster={false}
                        className={styles.form}
                      />
                    ) : null}
                  </span>
                  <span className={styles.name}>{item.name}</span>
                </StageLink>
              </li>
            );
          })}
        </ul>

        <div className={styles.panel} style={{ '--light': theme.accent } as React.CSSProperties}>
          <div className={styles.pager}>
            <button type="button" onClick={() => go(-1, false)} aria-label="Previous project">
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
                <path
                  d="m14.500 5.500-6.500 6.500 6.500 6.500"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.200"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <p className={styles.count}>
              {index + 1} of {projects.length}
            </p>
            <button type="button" onClick={() => go(1, false)} aria-label="Next project">
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
                <path
                  d="m9.500 5.500 6.500 6.500-6.500 6.500"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.200"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
          <div key={project.slug} className={styles.detail}>
            <h2>{project.headline}</h2>
            <p>{project.summary}</p>
          </div>
          <StageLink
            href={`/projects/${project.slug}`}
            className={styles.open}
            onClick={() => rememberProject(project.slug)}
          >
            Open {project.name}
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
              <path
                d="M4 12h15m-6-6.500L19.500 12 13 18.500"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.200"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </StageLink>
        </div>
      </section>

      <section className={styles.index} aria-labelledby="projects-index">
        <h2 id="projects-index">All six, in words</h2>
        <ol role="list">
          {projects.map((item, position) => (
            <li key={item.slug} style={{ '--light': themeOf(item.slug).accent } as React.CSSProperties}>
              <span className={styles.number} aria-hidden="true">
                {position + 1}
              </span>
              <div className={styles.entry}>
                <h3>
                  <StageLink href={`/projects/${item.slug}`} onClick={() => rememberProject(item.slug)}>
                    {item.name}
                    {item.alias ? <span className={styles.alias}> / {item.alias}</span> : null}
                  </StageLink>
                </h3>
                <p>{item.summary}</p>
              </div>
              <p className={styles.stack}>{item.stack.join(', ')}</p>
              {item.repository ? (
                <a className={styles.source} href={item.repository} target="_blank" rel="noopener">
                  Source
                  <span className="visually-hidden"> of {item.name} on GitHub (opens in a new tab)</span>
                </a>
              ) : (
                <span className={styles.closed}>Private source</span>
              )}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

export type { ProjectKey };
