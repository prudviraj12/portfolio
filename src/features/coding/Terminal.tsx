'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { playCue } from '@/audio/player';
import { stageLoop, useScrollProgress } from '@/stage/hooks';
import { StageMarker } from '@/stage/StageMarker';
import { keyboard, KEYS, sendWave, strike } from './keys';
import styles from './Terminal.module.css';

const NAMES = ['help', 'whoami', 'projects', 'skills', 'github', 'leetcode', 'contact', 'clear'] as const;
const LONGEST = 90;

interface Line {
  id: number;
  asked: string;
  said: string;
}

/** A toy with a fixed list of words. Whatever is typed is only looked up in that list and never leaves the page. */
export function Terminal({ answers }: { answers: Readonly<Record<string, string>> }) {
  /* It was in use a moment ago. */
  const [lines, setLines] = useState<Line[]>(() =>
    answers.whoami ? [{ id: 0, asked: 'whoami', said: answers.whoami }] : [],
  );
  const [text, setText] = useState('');
  const [back, setBack] = useState(0);
  const count = useRef(0);
  const root = useRef<HTMLElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  /** Phones do not say which key was pressed. Then the text that arrived tells. */
  const unnamed = useRef(false);
  useScrollProgress('coding-shell', root, { start: 'top bottom', end: 'bottom bottom' });

  useEffect(() => {
    if (screen.current) screen.current.scrollTop = screen.current.scrollHeight;
  }, [lines]);

  const press = (names: string | readonly string[]): void => {
    strike(names);
    stageLoop.poke(1200);
  };

  const run = (raw: string): void => {
    const asked = raw.trim();
    setText('');
    setBack(0);
    if (!asked) return;
    const name = asked.toLowerCase().replace(/\s+/g, ' ');
    if (name === 'clear') {
      setLines([]);
      return;
    }
    const replies: Record<string, string> = {
      ...answers,
      help: `${NAMES.join(', ')}. There may be others.`,
      sudo: 'Nice try. Be more specific about whom you want to hire.',
      'sudo hire prudvi': `Permission granted. Write to ${answers.contact}.`,
      ls: 'about  projects  skills  achievements  education  coding  contact',
      ping: 'pong, from Hyderabad',
      football: 'Try the menu. There is a ball in it.',
      exit: 'There is no way out. Have you seen the projects?',
      '42': 'As long as I live, there is a possibility.',
    };
    const known = Object.hasOwn(replies, name);
    if (name === 'sudo hire prudvi') {
      sendWave();
      stageLoop.poke(2400);
    }
    playCue(name === 'sudo hire prudvi' ? 'score' : known ? 'tick' : 'refuse');
    setLines((list) => [
      ...list.slice(-19),
      {
        id: ++count.current,
        asked: asked.slice(0, LONGEST),
        said: known ? replies[name]! : `${asked.slice(0, 40)}: not on the list. Try help.`,
      },
    ]);
  };

  /** The keys on the desk really type, for whoever tries. The field above does the same for everybody. */
  const under = (event: PointerEvent): number | null => keyboard.pick?.(event.clientX, event.clientY) ?? null;
  const onKeyPoint = (event: PointerEvent<HTMLDivElement>): void => {
    const hovered = event.pointerType === 'touch' ? null : under(event);
    event.currentTarget.dataset.over = hovered === null ? 'desk' : 'key';
    keyboard.hovered = hovered;
  };
  const onKeyDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return;
    const key = under(event);
    if (key === null) return;
    /* Whoever is writing in the field goes on writing there. */
    event.preventDefault();
    const { id } = KEYS[key]!;
    press([id]);
    if (id === 'Enter') run(text);
    else if (id === 'Backspace') setText((now) => now.slice(0, -1));
    else if (id.length === 1) setText((now) => (now + id).slice(0, LONGEST));
  };

  return (
    <section id="terminal" ref={root} className={styles.shell} aria-labelledby="terminal-title">
      <div className={styles.words}>
        <h2 id="terminal-title">Terminal</h2>
        <p>A simulation with a fixed list of commands. Nothing you type leaves this page.</p>
        <div className={styles.commands} role="group" aria-label="Commands">
          {NAMES.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => {
                press([...name, 'Enter']);
                run(name);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <div
        className={styles.screen}
        data-keys
        onClick={() => !getSelection()?.toString() && field.current?.focus({ preventScroll: true })}
      >
        <div ref={screen} className={styles.lines} role="log" aria-label="Output">
          {lines.map((line) => (
            <p key={line.id}>
              <span>{line.asked}</span>
              {line.said}
            </p>
          ))}
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            run(text);
          }}
        >
          <label htmlFor="terminal-field" className="visually-hidden">
            Type a command
          </label>
          <input
            ref={field}
            id="terminal-field"
            value={text}
            maxLength={LONGEST}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            placeholder="help"
            onChange={(event) => {
              const next = event.target.value;
              if (unnamed.current && next.length > text.length) press([next.at(-1)!]);
              setText(next);
            }}
            onKeyDown={(event) => {
              unnamed.current = event.key === 'Unidentified' || event.key === 'Process';
              if (!unnamed.current && !event.repeat) press([event.key]);
              if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
              event.preventDefault();
              const next = Math.min(lines.length, Math.max(0, back + (event.key === 'ArrowUp' ? 1 : -1)));
              setBack(next);
              setText(next ? lines[lines.length - next]!.asked : '');
            }}
          />
          <button type="submit">Run</button>
        </form>
      </div>
      <div
        className={styles.board}
        aria-hidden="true"
        onPointerDown={onKeyDown}
        onPointerMove={onKeyPoint}
        onPointerLeave={() => {
          keyboard.hovered = null;
          stageLoop.poke(400);
        }}
      >
        <StageMarker id="keyboard" className={styles.marker} />
      </div>
    </section>
  );
}
