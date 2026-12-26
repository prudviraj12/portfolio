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
  return names.length ? <p className={s.related}>Connected to {names.join(' · ')}</p> : null;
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
              {projectNames[slug]} ↗
            </StageLink>
          ))}
      </div>
    </>
  );
}

function List({ clusters, projectNames }: SkillsPageProps) {
  const skills = clusters.flatMap((group) => group.items);
  return (
    <div className={s.list}>
      {clusters.map((group) => (
        <section key={group.slug}>
          <header>
            <h2>{group.name}</h2>
            <p>{group.summary}</p>
          </header>
          <ul role="list">
            {group.items.map((skill) => (
              <li key={skill.id}>
                <h3>{skill.name}</h3>
                <Description skill={skill} projectNames={projectNames} />
                <Connections skill={skill} skills={skills} />
              </li>
            ))}
          </ul>
        </section>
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
          return [node.dataset.node, { x: b.x + b.width / 2 - rect.x, y: b.y + b.height / 2 - rect.y }];
        }),
      );
      base.querySelectorAll('path').forEach((path) => {
        const a = positions.get(path.dataset.from),
          b = positions.get(path.dataset.to);
        if (!a || !b) return;
        const x = (a.x + b.x) / 2;
        path.setAttribute(
          'd',
          'M' +
            a.x +
            ' ' +
            a.y +
            ' C' +
            x +
            ' ' +
            (a.y - 50) +
            ' ' +
            x +
            ' ' +
            (b.y + 50) +
            ' ' +
            b.x +
            ' ' +
            b.y,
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
          <section key={group.slug} className={s.cluster}>
            <StageMarker id={'cluster-' + i} className={s.center} />
            <h2>{group.name}</h2>
            {group.items.map((skill) => (
              <button
                key={skill.id}
                data-node={skill.id}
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
        <span className="label">{clusters.find((cluster) => cluster.items.includes(active))?.summary}</span>
        <h2>{active.name}</h2>
        <Description skill={active} projectNames={projectNames} />
        <Connections skill={active} skills={skills} />
        <button
          className={s.return}
          onClick={() => region.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus()}
        >
          Back to graph ↑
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
        <div>
          <h1>{copy.title}</h1>
          <p>{copy.introduction}</p>
        </div>
        <StageAnchor id="skills" theme="skills" className={s.metal} />
      </header>
      {clusters.length > 0 ? (
        <section className={s.explore}>
          <div className={s.controls}>
            <span className="label">
              {clusters.length} clusters · {clusters.reduce((total, c) => total + c.items.length, 0)} skills
            </span>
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
            <List {...props} />
          )}
        </section>
      ) : null}
    </div>
  );
}
