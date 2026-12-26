'use client';
import { useRef, useState, type ReactNode } from 'react';
import type { Project } from '@/content/schema';
import { StageAnchor } from '@/stage/StageAnchor';
import { checkCovers, useScrollProgress } from '@/stage/hooks';
import { useStage } from '@/stage/store';
import { STAGE_THEMES, type ProjectKey } from '@/stage/themes';
import { ProjectLinks } from './ProjectLinks';
import s from './Story.module.css';

export function Opening({
  project: p,
  children,
  exit,
}: {
  project: Project;
  children?: ReactNode;
  exit?: ReactNode;
}) {
  const key = p.slug as ProjectKey;
  const root = useRef<HTMLElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const [flat, setFlat] = useState(false);
  const calm = useStage((state) => state.motion === 'reduced');
  const view = useRef<HTMLDivElement>(null);
  useScrollProgress(key, root, {
    start: 'top top',
    end: 'bottom bottom',
    onChange(value) {
      if (!root.current || !text.current || !view.current) return;
      const t = calm || window.innerHeight <= 640 ? 0 : value;
      root.current.style.setProperty('--move', String(t));
      root.current.style.setProperty('--open', String(Math.max(0, (t - 0.55) / 0.45)));
      text.current.inert = t > 0.38;
      setFlat(t > 0.26);
      if (key === 'gallery-organizer' || key === 'digital-xerox') {
        const light = t > 0.91;
        if (light !== root.current.hasAttribute('data-stage-cover')) {
          if (light) root.current.dataset.stageCover = 'light';
          else delete root.current.dataset.stageCover;
          checkCovers();
        }
      }
      const element = view.current;
      const dx = (window.innerWidth - element.offsetWidth) / 2 - element.offsetLeft;
      element.style.translate = dx * Math.min(1, t * 1.55) + 'px 0';
    },
  });
  return (
    <header ref={root} className={s.track} data-kind={key}>
      <div className={s.hero}>
        <div className={s.copy} ref={text}>
          <p className={s.label}>
            {p.kicker}
            {p.alias ? ' / ' + p.alias : ''}
          </p>
          <h1>{p.name}</h1>
          <p className={s.headline}>{p.headline}</p>
          <p className={s.role}>{p.role}</p>
          <ProjectLinks project={p} demo />
        </div>
        <div ref={view} className={s.subject}>
          <StageAnchor
            ground={key === 'freelens-ai' ? 0.1 : 0.62}
            id={key}
            theme={key}
            shape={
              flat && key === 'ledgerly'
                ? 'bar'
                : flat && key === 'digital-xerox'
                  ? 'page'
                  : STAGE_THEMES[key].shape
            }
            rotation={flat ? [0, 0, 0] : STAGE_THEMES[key].rotation}
            className={s.metal}
          >
            {children}
          </StageAnchor>
        </div>
        {exit}
      </div>
    </header>
  );
}

function Copy({ body }: { body: string[] }) {
  return (
    <div className={s.copyBlock}>
      {body.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}
export function Story({
  project: p,
  children,
  diagram,
  after,
}: {
  project: Project;
  children: ReactNode;
  diagram?: ReactNode;
  after?: ReactNode;
}) {
  const { problem, demo, build, evidence, lessons } = p;
  const light = ['gallery-organizer', 'digital-xerox'].includes(p.slug);
  return (
    <div className={s.story} data-kind={p.slug} data-stage-cover={light ? 'light' : ''}>
      <section className={s.spread}>
        <h2>{problem.title}</h2>
        <Copy body={problem.body} />
      </section>
      {after}
      <section id="demo" aria-labelledby="demo-title" className={s.demo}>
        <div className={s.spread}>
          <h2 id="demo-title">{demo.title}</h2>
          <div>
            <p>{demo.introduction}</p>
            <p className={s.note}>{demo.notice}</p>
          </div>
        </div>
        {children}
      </section>
      <section className={s.build}>
        <h2>{build.title}</h2>
        {diagram}
        <ol className={s.steps} role="list">
          {build.flow.map((step, i) => (
            <li key={step.name}>
              <small>0{i + 1}</small>
              <strong>{step.name}</strong>
              <span>{step.detail}</span>
            </li>
          ))}
        </ol>
        <div className={s.spread}>
          <Copy body={build.body} />
          <dl>
            {build.stack.map((item) => (
              <div key={item.name}>
                <dt>{item.name}</dt>
                <dd>{item.purpose}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
      <section className={s.spread}>
        <div>
          <h2>{evidence.title}</h2>
          <Copy body={evidence.body} />
          {evidence.figures.map((f) => (
            <p key={f.label}>
              <strong>
                {f.value} {f.label}
              </strong>{' '}
              {f.detail}
            </p>
          ))}
          {evidence.source && <p>{evidence.source}</p>}
        </div>
        <div>
          {lessons.map((lesson) => (
            <article key={lesson.title}>
              <h3>{lesson.title}</h3>
              <p>{lesson.body}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
