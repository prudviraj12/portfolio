'use client';

import { useEffect, useRef, useState } from 'react';
import type { SiteCopy, SkillCluster } from '@/content/schema';
import { useMediaQuery, NARROW } from '@/lib/useMediaQuery';
import { StageAnchor } from '@/stage/StageAnchor';
import { StageMarker } from '@/stage/StageMarker';
import { StageLink } from '@/stage/navigation';
import { useScrollProgress, stageLoop } from '@/stage/hooks';
import s from './Network.module.css';

export interface SkillsPageProps {
  clusters: SkillCluster[];
  copy: SiteCopy['skills'];
  projectNames: Record<string, string>;
}

type Skill = SkillCluster['items'][number];

function Connections({ skill, skills }: { skill: Skill; skills: Skill[] }) {
  const names = skills
    .filter(
      (other) => other !== skill && (other.related.includes(skill.id) || skill.related.includes(other.id)),
    )
    .map((other) => other.name);
  return names.length ? <p className={s.related}>Works with {names.join(', ')}.</p> : null;
}
function Description({
  skill,
  projectNames,
}: {
  skill: Skill;
  projectNames: SkillsPageProps['projectNames'];
}) {
  return (
    <>
      <p>{skill.usage}</p>
      <div className={s.links}>
        {skill.projects
          .filter((slug) => projectNames[slug])
          .map((slug) => (
            <StageLink key={slug} href={'/projects/' + slug}>
              {projectNames[slug]}
            </StageLink>
          ))}
      </div>
    </>
  );
}

/** On a phone only the first group is open, so all six can be seen at once. */
function List({ clusters, projectNames, folded = false }: SkillsPageProps & { folded?: boolean }) {
  const skills = clusters.flatMap((group) => group.items);
  return (
    <div className={s.list}>
      {clusters.map((group, i) => (
        <details key={group.slug} open={!folded || i === 0}>
          <summary>
            <h2>{group.name}</h2>
            <p>{group.summary}</p>
          </summary>
          <ul role="list">
            {group.items.map((skill) => (
              <li key={skill.id}>
                <h3>{skill.name}</h3>
                <Description skill={skill} projectNames={projectNames} />
                <Connections skill={skill} skills={skills} />
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}

function Network({ clusters, projectNames }: SkillsPageProps) {
  const skills = clusters.flatMap((c) => c.items);
  const [selected, select] = useState('');
  const [hover, highlight] = useState('');
  const active =
    skills.find((skill) => skill.id === selected) ??
    skills.find((skill) => skill.id === 'python') ??
    skills[0];
  const focused = skills.find((skill) => skill.id === hover) ?? active;
  const region = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const edges = skills.flatMap((skill) =>
    skill.related
      .filter(
        (other) =>
          other !== skill.id &&
          skills.some((s) => s.id === other && (!s.related.includes(skill.id) || skill.id < other)),
      )
      .map((other) => [skill.id, other] as const),
  );
  useEffect(() => {
    const base = region.current;
    if (!base) return;
    const nodes = Array.from(base.querySelectorAll<HTMLElement>('[data-node]'));
    const draw = () => {
      const rect = base.getBoundingClientRect();
      const positions = new Map(
        nodes.map((node) => {
          const b = node.getBoundingClientRect();
          return [
            node.dataset.node,
            {
              x: b.x + b.width / 2 - rect.x,
              y: b.y + b.height / 2 - rect.y,
              w: b.width / 2,
              h: b.height / 2,
            },
          ];
        }),
      );
      base.querySelectorAll('path').forEach((path) => {
        const from = positions.get(path.dataset.from);
        const to = positions.get(path.dataset.to);
        if (!from || !to) return;
        /* A thread begins at the edge of a word and never runs through its letters. */
        const edge = (p: typeof from, q: typeof from) => {
          const [dx, dy] = [q.x - p.x, q.y - p.y];
          const reach = Math.min(
            p.w / Math.max(Math.abs(dx), 1),
            (p.h * 0.86) / Math.max(Math.abs(dy), 1),
            0.5,
          );
          return { x: p.x + dx * reach, y: p.y + dy * reach };
        };
        const [a, b] = [edge(from, to), edge(to, from)];
        /* A slack thread: it leaves both words sideways and sags a little in between. */
        const sag = Math.min(90, Math.abs(a.x - b.x) * 0.16);
        path.setAttribute(
          'd',
          `M${a.x} ${a.y}C${(a.x * 2 + b.x) / 3} ${a.y + sag} ${(a.x + b.x * 2) / 3} ${b.y + sag} ${b.x} ${b.y}`,
        );
      });
      stageLoop.poke();
    };
    const observer = new ResizeObserver(draw);
    observer.observe(base);
    nodes.forEach((node) => observer.observe(node));
    draw();
    return () => observer.disconnect();
  }, [clusters]);
  if (!active || !focused) return null;
  const connected = (skill: Skill) =>
    focused.id === skill.id || focused.related.includes(skill.id) || skill.related.includes(focused.id);
  return (
    <div className={s.network}>
      <div ref={region} className={s.graph} onPointerLeave={() => highlight('')}>
        <svg aria-hidden width="100%" height="100%">
          {edges.map(([from, to]) => (
            <path
              key={from + ':' + to}
              data-from={from}
              data-to={to}
              data-active={focused.id === from || focused.id === to}
            />
          ))}
        </svg>
        {clusters.map((group, i) => (
          <section
            key={group.slug}
            className={s.cluster}
            data-place={i}
            data-cluster={group.items.some(connected) ? 'lit' : ''}
          >
            <StageMarker id={'cluster-' + i} className={s.center} />
            <h2>{group.name}</h2>
            {group.items.map((skill) => (
              <button
                key={skill.id}
                data-node={skill.id}
                data-large={skill.id === 'python' ? 'most' : skill.emphasis || undefined}
                data-linked={connected(skill)}
                aria-pressed={active.id === skill.id}
                onPointerEnter={() => highlight(skill.id)}
                onFocus={() => highlight(skill.id)}
                onBlur={() => highlight('')}
                aria-controls="skill-detail"
                onClick={() => {
                  select(skill.id);
                  highlight(skill.id);
                  requestAnimationFrame(() => {
                    const el = panel.current;
                    if (!el) return;
                    const r = el.getBoundingClientRect();
                    if (r.top < 60 || r.bottom > window.innerHeight - 110) {
                      el.focus({ preventScroll: true });
                      el.scrollIntoView({ block: 'center' });
                    }
                  });
                }}
              >
                {skill.name}
              </button>
            ))}
          </section>
        ))}
      </div>
      <aside id="skill-detail" tabIndex={-1} ref={panel} className={s.panel} aria-live="polite">
        <h2>{active.name}</h2>
        <Description skill={active} projectNames={projectNames} />
        <Connections skill={active} skills={skills} />
        <button
          className={s.return}
          onClick={() => region.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus()}
        >
          Back to the graph
        </button>
      </aside>
    </div>
  );
}

export function SkillsPage(props: SkillsPageProps) {
  const { clusters, copy } = props;
  const mobile = useMediaQuery(NARROW);
  const [choice, set] = useState<boolean | null>(null);
  const graph = choice ?? !mobile;
  const hero = useRef<HTMLElement>(null);
  useScrollProgress('neural', hero, { start: 'top top', end: 'bottom 15%' });
  return (
    <div className={s.skills}>
      <header ref={hero} className={s.hero}>
        <StageAnchor id="skills" theme="skills" ground={0.4} className={s.metal} />
        <h1>{copy.title}</h1>
        <p>{copy.introduction}</p>
      </header>
      {clusters.length > 0 ? (
        <section className={s.explore}>
          <div className={s.controls}>
            <div className="glass">
              <button aria-pressed={graph} onClick={() => set(true)}>
                Graph
              </button>
              <button aria-pressed={!graph} onClick={() => set(false)}>
                List
              </button>
            </div>
          </div>
          {graph ? (
            <>
              <Network {...props} />
              <noscript>
                <List {...props} />
              </noscript>
            </>
          ) : (
            <List {...props} folded={mobile} />
          )}
        </section>
      ) : null}
    </div>
  );
}
