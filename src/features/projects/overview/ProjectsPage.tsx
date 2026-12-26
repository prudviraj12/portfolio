'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import type { SiteCopy } from '@/content/schema';
import { Silhouette } from '@/components/Silhouette';
import { NARROW } from '@/lib/useMediaQuery';
import { StageAnchor } from '@/stage/StageAnchor';
import { StageLink } from '@/stage/navigation';
import { stageState, useStage } from '@/stage/store';
import { STAGE_THEMES } from '@/stage/themes';
import { inWords, isArrowKey, neighbourOf, sideOf } from './formation';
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
const light = (slug: string) => ({ '--light': themeOf(slug).accent }) as CSSProperties;

function Chevron({ back = false }: { back?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
      <path
        d={back ? 'm14.500 5.500-6.500 6.500 6.500 6.500' : 'm9.500 5.500 6.500 6.500-6.500 6.500'}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.200"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ProjectsPage({
  copy,
  projects,
}: {
  copy: SiteCopy['projects'];
  projects: OverviewProject[];
}) {
  const track = useRef<HTMLUListElement>(null);
  const [selected, setSelected] = useState(projects[0]?.slug ?? '');
  /** Said to screen readers when the choice changes without the focus moving to the project. */
  const [spoken, setSpoken] = useState('');
  const saying = useRef<number | undefined>(undefined);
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

  /** Swiping past several projects says only the one it ends on. */
  const say = useCallback(
    (slug: string) => {
      window.clearTimeout(saying.current);
      saying.current = window.setTimeout(() => {
        const item = projects.find((candidate) => candidate.slug === slug);
        if (item) setSpoken(`${item.name}. ${item.headline}`);
      }, 450);
    },
    [projects],
  );
  useEffect(() => () => window.clearTimeout(saying.current), []);

  const show = useCallback(
    (index: number, focus: boolean) => {
      const next = projects[index];
      if (!next) return;
      select(next.slug);
      const cell = track.current?.querySelector<HTMLElement>(`[data-cell="${next.slug}"]`);
      cell?.scrollIntoView({
        block: 'nearest',
        inline: 'center',
        behavior: stageState().motion === 'reduced' ? 'instant' : 'smooth',
      });
      if (focus) cell?.querySelector('a')?.focus({ preventScroll: true });
      else say(next.slug);
    },
    [projects, say, select],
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
      if (!best) return;
      if (best !== useOverview.getState().selected) say(best);
      select(best);
    };
    const onScroll = (): void => {
      frame ||= requestAnimationFrame(settle);
    };
    node.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      node.removeEventListener('scroll', onScroll);
    };
  }, [say, select]);

  if (!project)
    return (
      <section style={{ padding: '20vh var(--gutter)' }}>
        <h1>Projects</h1>
        <p>No projects are published right now.</p>
        <StageLink href="/">Back home</StageLink>
      </section>
    );

  const index = projects.indexOf(project);
  const { length } = projects;
  const step = (by: number): void => show((index + by + length) % length, false);
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !isArrowKey(event.key)) return;
    event.preventDefault();
    show(neighbourOf(index, event.key, length, !window.matchMedia(NARROW).matches), true);
  };
  /** Pointing at a project anywhere on the page chooses it, and so do keyboard focus and a swipe. */
  const chooses = (slug: string) => ({
    onPointerEnter: (event: PointerEvent) => event.pointerType !== 'touch' && select(slug),
    onFocus: () => select(slug),
    onClick: () => rememberProject(slug),
  });

  return (
    <div className={styles.page} style={light(project.slug)}>
      <div className={styles.room} aria-hidden="true" />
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
            const current = item.slug === project.slug;
            return (
              <li key={item.slug} className={styles.cell} data-cell={item.slug} data-position={position}>
                <StageLink
                  href={`/projects/${item.slug}`}
                  className={styles.plate}
                  data-selected={current || undefined}
                  aria-describedby={`about-${item.slug}`}
                  style={light(item.slug)}
                  {...chooses(item.slug)}
                >
                  <span className={styles.place} data-plate-place="">
                    <span className={styles.face} data-plate-face={item.slug}>
                      <Silhouette shape={themeOf(item.slug).shape} size="52%" className={styles.symbol} />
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
                  </span>
                  <span className={styles.name}>{item.name}</span>
                </StageLink>
              </li>
            );
          })}
        </ul>

        <div className={styles.panel}>
          <div className={styles.pager}>
            <button type="button" onClick={() => step(-1)} aria-label="Previous project">
              <Chevron back />
            </button>
            <p className={styles.count}>
              {index + 1} of {length}
            </p>
            <button type="button" onClick={() => step(1)} aria-label="Next project">
              <Chevron />
            </button>
          </div>
          {/* All of them share one place that is as tall as the longest, so choosing never moves anything. */}
          <div className={styles.details}>
            {projects.map((item, position) => (
              <div
                key={item.slug}
                id={`about-${item.slug}`}
                className={styles.detail}
                data-side={sideOf(position, index)}
                aria-hidden={position !== index}
              >
                <h2>{item.headline}</h2>
                <p>{item.summary}</p>
              </div>
            ))}
          </div>
          <StageLink
            href={`/projects/${project.slug}`}
            className={styles.open}
            onClick={() => rememberProject(project.slug)}
          >
            <span key={project.slug} className={styles.openName}>
              Open {project.name}
            </span>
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
          <p className="visually-hidden" role="status">
            {spoken}
          </p>
        </div>
      </section>

      <section className={styles.index} aria-labelledby="projects-index">
        <h2 id="projects-index">All {inWords(length)}, in words</h2>
        <ol role="list">
          {projects.map((item) => {
            const { onClick, ...pointing } = chooses(item.slug);
            return (
              <li
                key={item.slug}
                className={styles.row}
                style={light(item.slug)}
                data-selected={item.slug === project.slug || undefined}
                {...pointing}
              >
                <div className={styles.entry}>
                  <h3>
                    <StageLink href={`/projects/${item.slug}`} className={styles.into} onClick={onClick}>
                      {item.name}
                      {item.alias ? <span className={styles.alias}> / {item.alias}</span> : null}
                    </StageLink>
                  </h3>
                  <p>{item.summary}</p>
                </div>
                <div className={styles.made}>
                  <p>{item.stack.join(', ')}</p>
                  {item.repository ? (
                    <a className={styles.source} href={item.repository} target="_blank" rel="noopener">
                      Source
                      <span className="visually-hidden"> of {item.name} on GitHub (opens in a new tab)</span>
                    </a>
                  ) : (
                    <span className={styles.closed}>Private source</span>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        {/* Beside the list the metal shows the project the visitor is reading about. It can be taken in hand. */}
        <div className={styles.stand}>
          {phase === 'open' && isProjectKey(project.slug) ? (
            <StageAnchor id="projects-stand" theme={project.slug} grab className={styles.sculpture} />
          ) : null}
        </div>
      </section>
    </div>
  );
}
