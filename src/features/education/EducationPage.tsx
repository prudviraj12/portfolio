'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Education, SiteCopy } from '@/content/schema';
import { playCue } from '@/audio/player';
import { daysBetween, formatDateRange, todayInIndia } from '@/lib/dates';
import { clamp } from '@/lib/math';
import { NARROW, useMediaQuery } from '@/lib/useMediaQuery';
import { StageAnchor } from '@/stage/StageAnchor';
import { StageLink } from '@/stage/navigation';
import { useStage } from '@/stage/store';
import { stageLoop } from '@/stage/hooks';
import { Plate } from './Plates';
import { useHand } from './useHand';
import { volume } from './volume';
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
  /* The book has to be printed again when a day has passed. */
  useEffect(() => {
    volume.edition += 1;
    stageLoop.poke();
  }, [remaining]);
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
function Text({ chapter, projectNames }: { chapter: Chapter; projectNames: Record<string, string> }) {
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
            <StageLink href={'/projects/' + topic.project}>
              <span>{projectNames[topic.project]}</span>
            </StageLink>
          ) : null}
        </section>
      ))}
    </>
  );
}

/**
 * A bound book on a desk. With live 3D the scene draws it: cloth, boards, a spine that turns, and sheets that bend.
 * Every page is printed from the elements below, which stay in place for reading aloud, for links and for the keyboard.
 */
export function EducationPage({ education: e, copy, projectNames }: EducationPageProps) {
  const [index, setIndex] = useState(-1);
  const [read, setRead] = useState(false);
  const calm = useStage((state) => state.motion === 'reduced');
  const live = useStage((state) => state.mode === 'webgl');
  const narrow = useMediaQuery(NARROW);
  const book = useRef<HTMLDivElement>(null);
  const right = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const count = e.chapters.length;
  const isOpen = index >= 0;
  const last = index === count - 1;

  useEffect(() => {
    volume.leaves.reset(count);
    volume.title = copy.title;
    volume.years = `${e.startYear} to ${e.endYear}`;
    volume.edition += 1;
    stageLoop.poke();
    return () => volume.leaves.reset(count);
  }, [count, copy.title, e.startYear, e.endYear]);

  /** Can be called at any moment. Whatever is in the air changes its way from where it is. */
  const turn = useCallback(
    (next: number): void => {
      const to = next < 0 || next >= count ? -1 : clamp(next, 0, count - 1);
      volume.leaves.open(to);
      if (calm) volume.leaves.settle();
      stageLoop.poke(1200);
      playCue('page');
      setIndex(to);
      if (to < 0) setRead(true);
    },
    [count, calm],
  );
  useHand(book, right, { active: isOpen && live && !calm, single: narrow, onTurn: turn });

  /* The keyboard goes into the book when it opens and back to the button when it closes. */
  const was = useRef(isOpen);
  useEffect(() => {
    if (was.current === isOpen) return;
    was.current = isOpen;
    (isOpen ? book : button).current?.focus({ preventScroll: true });
  }, [isOpen]);

  /* The dock makes room while somebody reads. */
  useEffect(() => {
    const { dataset } = document.documentElement;
    if (isOpen) dataset.reading = '';
    else delete dataset.reading;
    return () => void delete dataset.reading;
  }, [isOpen]);

  const touch = (on: boolean): void => {
    volume.touched = on;
    stageLoop.poke();
  };
  return (
    <div
      className={s.desk}
      data-book={isOpen ? 'open' : 'closed'}
      data-keys
      onKeyDown={(event) => {
        if (!isOpen || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          turn(index + (event.key === 'ArrowLeft' ? -1 : 1));
        } else if (event.key === 'Escape') turn(-1);
      }}
    >
      <header className={s.info}>
        <h1>{copy.title}</h1>
        <div className={s.facts} inert={isOpen}>
          <h2>{e.institution}</h2>
          <p>
            {e.degree}, {e.branch}
          </p>
          <p>
            {e.startYear} to {e.endYear}. {e.year}, {e.semester.toLowerCase()}.
          </p>
          <Graduation education={e} />
          <div className={s.start}>
            <button
              ref={button}
              type="button"
              onClick={() => turn(0)}
              onPointerEnter={() => touch(true)}
              onPointerLeave={() => touch(false)}
              onFocus={() => touch(true)}
              onBlur={() => touch(false)}
            >
              {read ? 'Read again' : 'Open the book'}
            </button>
            <p>{copy.introduction}</p>
          </div>
        </div>
      </header>

      {/* The book can be opened by touching it as well. The button beside it does the same for the keyboard. */}
      <div
        className={s.anchor}
        onClick={isOpen ? undefined : () => turn(0)}
        onPointerEnter={() => touch(true)}
        onPointerLeave={() => touch(false)}
      >
        <StageAnchor id="education" theme="education" className={s.fill} ground={0} />
      </div>

      <div className={s.reading} inert={!isOpen}>
        <div ref={book} className={s.volume} tabIndex={-1} role="region" aria-label="Open book">
          {e.chapters.map((chapter, i) => (
            <div
              key={chapter.id}
              className={s.spread}
              data-open={i === index || undefined}
              inert={i !== index}
            >
              <div className={`${s.page} ${s.left}`} data-page={`${i}-left`}>
                <Plate
                  chapter={chapter}
                  first={i === 0}
                  education={e}
                  projectNames={projectNames}
                  onOpen={turn}
                  current={index}
                />
              </div>
              <div
                ref={i === 0 ? right : undefined}
                className={`${s.page} ${s.right}`}
                data-page={`${i}-right`}
                data-short={!chapter.topics.length || undefined}
              >
                <article>
                  <Text chapter={chapter} projectNames={projectNames} />
                  {i === count - 1 ? <Graduation education={e} /> : null}
                </article>
                <p className={s.folio} aria-hidden="true">
                  {i * 2 + 1}
                </p>
              </div>
            </div>
          ))}
        </div>
        <nav aria-label="Book pages" className={s.controls}>
          <button type="button" onClick={() => turn(index - 1)}>
            {index <= 0 ? 'Cover' : 'Previous'}
          </button>
          <output>
            {Math.max(index, 0) + 1} of {count}
          </output>
          <button type="button" onClick={() => turn(index + 1)}>
            {last ? 'Close book' : 'Next'}
          </button>
        </nav>
        <p className="visually-hidden" role="status">
          {isOpen ? e.chapters[index]!.title : ''}
        </p>
      </div>
    </div>
  );
}
