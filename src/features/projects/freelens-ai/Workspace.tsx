'use client';

import { useEffect, useRef, useState } from 'react';
import type { Project } from '@/content/schema';
import { playCue } from '@/audio/player';
import { StageAnchor } from '@/stage/StageAnchor';
import { useStage } from '@/stage/store';
import {
  AGENCIES,
  ask,
  bankOf,
  MISSING,
  NOTHING_LEARNED,
  QUESTIONS,
  retain,
  type AgencyId,
  type QuestionId,
} from './memory';
import { perform, PHASE, type Act } from './nucleus';
import styles from './Workspace.module.css';

const DOING: Record<Act, string> = {
  rest: 'At rest',
  recall: 'Recall: looking for memories',
  reflect: 'Reflect: writing from what was found',
  retain: 'Retain: storing a new fact',
};

export function Workspace({ demo }: { demo: Project['demo'] }) {
  const [agency, setAgency] = useState<AgencyId>('northlight');
  const [question, setQuestion] = useState<QuestionId | null>(null);
  const [learned, setLearned] = useState(NOTHING_LEARNED);
  const [act, setAct] = useState<Act>('rest');
  const [came, setCame] = useState<string | null>(null);
  const answer = useRef<HTMLDivElement>(null);
  const core = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  const calm = useStage((state) => state.motion === 'reduced');

  const bank = bankOf(agency, learned);
  const reply = question ? ask(agency, question, learned) : null;
  const lit = act === 'reflect' || (act === 'rest' && question) ? reply?.used.map((memory) => memory.id) : [];
  const name = AGENCIES.find((entry) => entry.id === agency)!.name;
  const missing =
    question === 'approval' && agency === 'northlight' && reply && !reply.known && act === 'rest';

  const clear = (): void => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
  };
  useEffect(
    () => () => {
      clear();
      perform('rest');
    },
    [],
  );
  const play = (acts: Act[]): void => {
    clear();
    setCame(null);
    if (calm) {
      setAct('rest');
      return;
    }
    acts.forEach((next, i) =>
      timers.current.push(
        window.setTimeout(() => {
          setAct(next);
          perform(next);
          if (next === 'rest') playCue('confirm');
          else playCue('shimmer');
        }, i * PHASE),
      ),
    );
  };
  const inquire = (id: QuestionId): void => {
    setQuestion(id);
    play(['recall', 'reflect', 'rest']);
  };
  const half = Math.ceil(bank.length / 2);

  const note = (memory: (typeof bank)[number], i: number) => {
    const used = reply?.used.findIndex((entry) => entry.id === memory.id) ?? -1;
    const on = lit?.includes(memory.id) ?? false;
    return (
      <li
        key={`${agency}-${memory.id}`}
        id={`memory-${memory.id}`}
        tabIndex={-1}
        data-thread
        data-lit={on || (act === 'retain' && memory.id === MISSING.id) || undefined}
        data-came={came === memory.id || undefined}
        style={{ '--i': i } as React.CSSProperties}
      >
        <h4>{memory.title}</h4>
        <p>
          {memory.before ? `${memory.before} ` : null}
          <mark>{memory.key}</mark>
          {memory.after ? ` ${memory.after}` : null}
        </p>
        {on && used >= 0 ? <small>Used in the answer as {used + 1}</small> : null}
        {came === memory.id ? (
          <button
            type="button"
            onClick={() => {
              setCame(null);
              answer.current?.focus();
            }}
          >
            Back to the answer
          </button>
        ) : null}
      </li>
    );
  };

  return (
    <section id="demo" className={styles.demo} aria-labelledby="demo-title" data-threads="demo">
      <header className={styles.head}>
        <h2 id="demo-title">{demo.title}</h2>
        <div>
          <p>{demo.introduction}</p>
          <p className={styles.notice}>{demo.notice}</p>
        </div>
      </header>

      <fieldset className={styles.agencies}>
        <legend>You are signed in at</legend>
        {AGENCIES.map((entry) => (
          <label key={entry.id}>
            <input
              type="radio"
              name="freelens-agency"
              checked={agency === entry.id}
              onChange={() => {
                setAgency(entry.id);
                play(question ? ['recall', 'reflect', 'rest'] : ['rest']);
              }}
            />
            <span>{entry.name}</span>
          </label>
        ))}
      </fieldset>

      <div className={styles.space}>
        <ul role="list" className={styles.memories} aria-label={`What ${name} remembers, first part`}>
          {bank.slice(0, half).map(note)}
        </ul>

        <div className={styles.middle}>
          <div ref={core} className={styles.core}>
            <i data-nucleus />
            <StageAnchor
              id="freelens-centre"
              theme="freelens-ai"
              ground={0}
              poster="core"
              className={styles.anchor}
            />
          </div>
          <p className={styles.doing} aria-hidden="true">
            {DOING[act]}
          </p>
          <div className={styles.questions} role="group" aria-label="Ask a question">
            {QUESTIONS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                aria-pressed={question === entry.id}
                onClick={() => inquire(entry.id)}
              >
                {entry.text}
              </button>
            ))}
          </div>
        </div>

        <ul role="list" className={styles.memories} aria-label={`What ${name} remembers, second part`}>
          {bank.slice(half).map((memory, i) => note(memory, half + i))}
        </ul>

        <div
          ref={answer}
          tabIndex={-1}
          className={styles.answer}
          aria-live="polite"
          data-busy={act !== 'rest'}
        >
          {!reply ? (
            <p className={styles.empty}>Pick a question. The memories that matter will light up.</p>
          ) : act === 'rest' ? (
            <>
              <h3>Example answer</h3>
              <p key={`${agency}-${question}-${bank.length}`} className={styles.said}>
                {reply.parts.map((part, i) =>
                  typeof part === 'string' ? (
                    <span key={i} style={{ '--i': i } as React.CSSProperties}>
                      {part}
                    </span>
                  ) : (
                    <a
                      key={i}
                      href={`#memory-${reply.used[part]!.id}`}
                      style={{ '--i': i } as React.CSSProperties}
                      aria-label={`Source ${part + 1}: ${reply.used[part]!.title}`}
                      onClick={(event) => {
                        event.preventDefault();
                        const { id } = reply.used[part]!;
                        setCame(id);
                        const node = document.getElementById(`memory-${id}`);
                        node?.focus({ preventScroll: true });
                        node?.scrollIntoView({ block: 'nearest', behavior: calm ? 'instant' : 'smooth' });
                      }}
                    >
                      {part + 1}
                    </a>
                  ),
                )}
              </p>
              {missing ? (
                <p className={styles.teach}>
                  Somebody knows it, but never wrote it down: “{MISSING.key}”
                  <button
                    type="button"
                    onClick={() => {
                      setLearned(retain('northlight', MISSING, learned));
                      setQuestion(null);
                      play(['retain', 'rest']);
                      /* Show where the fact goes. */
                      if ((core.current?.getBoundingClientRect().top ?? 0) < 0)
                        core.current?.scrollIntoView({
                          block: 'start',
                          behavior: calm ? 'instant' : 'smooth',
                        });
                    }}
                  >
                    Tell the agency
                  </button>
                </p>
              ) : null}
              {agency === 'harbour' && !reply.known ? (
                <p className={styles.teach}>
                  Northlight Studio may know. Its memory cannot be reached from here, and that is the point.
                </p>
              ) : null}
            </>
          ) : (
            <p className={styles.empty}>{DOING[act]}</p>
          )}
          {question || learned.northlight.length ? (
            <button
              type="button"
              className={styles.reset}
              onClick={() => {
                setLearned(NOTHING_LEARNED);
                setQuestion(null);
                setAgency('northlight');
                play(['rest']);
              }}
            >
              Start again
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
