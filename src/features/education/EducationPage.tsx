'use client';

import { useEffect, useRef, useState } from 'react';
import type { Education, SiteCopy } from '@/content/schema';
import { daysBetween, formatDateRange, todayInIndia } from '@/lib/dates';
import { StageAnchor } from '@/stage/StageAnchor';
import { StageLink } from '@/stage/navigation';
import { useStage } from '@/stage/store';
import { stageLoop } from '@/stage/hooks';
import s from './Book.module.css';

export interface EducationPageProps {
  education: Education;
  copy: SiteCopy['education'];
  projectNames: Record<string, string>;
}

function Graduation({ education }: { education: Education }) {
  const [today, setToday] = useState('');
  const date = education.graduationDate;
  useEffect(() => {
    if (!date) return;
    const refresh = () => setToday(todayInIndia());
    const first = setTimeout(refresh, 0);
    const timer = setInterval(refresh, 60000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [date]);
  const remaining = date && today ? daysBetween(today, date) : null;
  return (
    <p>
      Expected graduation: {date ? formatDateRange(date) : education.endYear}
      {remaining !== null && remaining >= 0 ? (
        <strong>
          {remaining === 0 ? 'Today' : remaining + (remaining === 1 ? ' day left' : ' days left')}
        </strong>
      ) : null}
    </p>
  );
}

type Chapter = Education['chapters'][number];
function Page({ chapter, projectNames }: { chapter: Chapter; projectNames: Record<string, string> }) {
  return (
    <>
      <h2>{chapter.title}</h2>
      {chapter.body.map((text, i) => (
        <p key={i}>{text}</p>
      ))}
      {chapter.topics.map((topic, i) => (
        <section key={i}>
          <h3>{topic.name}</h3>
          <p>{topic.note}</p>
          {topic.project && projectNames[topic.project] ? (
            <StageLink href={'/projects/' + topic.project}>{projectNames[topic.project]}</StageLink>
          ) : null}
        </section>
      ))}
    </>
  );
}

const SEGMENTS = 22;
/** Integrate tangent angles along a sheet. Each strip starts at the previous one's free edge. */
function TurningLeaf({ direction }: { direction: number }) {
  const leaf = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!leaf.current || direction === 0) return;
    const strips = Array.from(leaf.current.children) as HTMLElement[];
    let frame = 0;
    const start = performance.now();
    const draw = (time: number) => {
      if (!leaf.current) return;
      const t = Math.min(1, Math.max(0, (time - start) / 720));
      const turn = (1 - Math.cos(Math.PI * t)) / 2;
      const progress = direction > 0 ? turn : 1 - turn;
      const bend = 0.82 * Math.sin(Math.PI * progress);
      const width = leaf.current.offsetWidth / SEGMENTS;
      let x = 0,
        z = 0;
      strips.forEach((strip, i) => {
        const angle = Math.PI * progress + bend * (0.52 - i / SEGMENTS);
        strip.style.transform = 'translate3d(' + x + 'px,0,' + z + 'px) rotateY(' + -angle + 'rad)';
        strip.style.filter = 'brightness(' + (1 - 0.45 * Math.sin(angle)) + ')';
        x += width * Math.cos(angle);
        z += width * Math.sin(angle);
      });
      leaf.current.style.opacity = String(Math.min(1, (1 - t) * 5));
      if (t < 1) frame = requestAnimationFrame(draw);
    };
    draw(start);
    return () => cancelAnimationFrame(frame);
  }, [direction]);
  return (
    <div className={s.leaf} aria-hidden ref={leaf}>
      {Array.from({ length: SEGMENTS }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  );
}

export function EducationPage({ education: e, copy, projectNames }: EducationPageProps) {
  const [state, set] = useState({ index: -1, direction: 0 });
  const reduced = useStage((st) => st.motion === 'reduced');
  const [closed, setClosed] = useState(false);
  const [closing, setClosing] = useState(false);
  const book = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const { index, direction } = state;
  const current = e.chapters[index];
  const last = index === e.chapters.length - 1;
  function turn(next: number) {
    if (closing) return;
    if (next < 0 || next >= e.chapters.length) {
      if (reduced) finish();
      else setClosing(true);
      return;
    }
    setClosed(false);
    set({ index: next, direction: index === -1 ? 0 : Math.sign(next - index) });
    stageLoop.poke(1250);
    requestAnimationFrame(() => {
      if (book.current) {
        if (index === -1) book.current.focus({ preventScroll: true });
        book.current.scrollIntoView({ block: 'start', behavior: reduced ? 'instant' : 'smooth' });
      }
    });
  }
  function finish() {
    setClosing(false);
    setClosed(true);
    set({ index: -1, direction: 0 });
    stageLoop.poke(1250);
    requestAnimationFrame(() => {
      button.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' });
    });
  }
  return (
    <div
      className={s.desk}
      data-book={current ? 'reading' : closed ? 'closed' : 'open'}
      data-keys
      onKeyDown={(event) => {
        if (!current || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          turn(index + (event.key === 'ArrowLeft' ? -1 : 1));
        }
      }}
    >
      <header className={s.cover} hidden={!!current}>
        <div className={s.info}>
          <h1>{copy.title}</h1>
          <div>
            <h2>{e.institution}</h2>
            <p>
              {e.degree}, {e.branch}
            </p>
            <p>
              {e.startYear} to {e.endYear}
            </p>
          </div>
          <div>
            <h2>{e.year}</h2>
            <p>{e.semester}</p>
            <Graduation education={e} />
          </div>
          <div className={s.start}>
            <button ref={button} onClick={() => turn(0)}>
              {closed ? 'Read again' : 'Open the book'}
            </button>
            <p>{copy.introduction}</p>
          </div>
        </div>
      </header>
      <StageAnchor
        id="education"
        theme="education"
        className={s.anchor}
        ground={0.5}
        hidden={() => Boolean(current && !closing)}
      />
      {current ? (
        <div
          className={s.reading}
          tabIndex={-1}
          ref={book}
          aria-label={copy.title}
          role="region"
          data-closing={closing}
        >
          <h1 className="visually-hidden">{copy.title}</h1>
          <div
            className={s.volume}
            data-stage-cover="light"
            onAnimationEnd={(event) => {
              if (closing && event.currentTarget === event.target) finish();
            }}
          >
            <div className={s.contents}>
              <div className={s.title}>{copy.title}</div>
              <p>{e.institution}</p>
              <p>
                {e.degree}, {e.branch}
              </p>
              <ol>
                {e.chapters.map((chapter, i) => (
                  <li key={chapter.id}>
                    <button onClick={() => turn(i)} aria-current={index === i ? 'page' : undefined}>
                      {chapter.title}
                    </button>
                  </li>
                ))}
              </ol>
            </div>
            <article className={s.page} aria-live="polite">
              <span>
                {e.year}, {e.semester.toLowerCase()}
              </span>
              <Page chapter={current} projectNames={projectNames} />
              {last ? <Graduation education={e} /> : null}
            </article>
            {direction !== 0 && !reduced ? <TurningLeaf key={index + '-leaf'} direction={direction} /> : null}
          </div>
          <nav aria-label="Book pages" className={s.controls}>
            <button onClick={() => turn(index - 1)}>{index === 0 ? 'Cover' : 'Previous'}</button>
            <output>
              {index + 1} of {e.chapters.length}
            </output>
            <button onClick={() => turn(index + 1)}>{last ? 'Close book' : 'Next'}</button>
          </nav>
        </div>
      ) : null}
      <noscript>
        {e.chapters.map((chapter) => (
          <article key={chapter.id} className={s.page}>
            <Page chapter={chapter} projectNames={projectNames} />
          </article>
        ))}
      </noscript>
    </div>
  );
}
