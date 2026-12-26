'use client';

import { useEffect, useRef, useState } from 'react';
import { playCue } from '@/audio/player';
import styles from './Terminal.module.css';

const NAMES = ['help', 'whoami', 'projects', 'skills', 'github', 'leetcode', 'contact', 'clear'] as const;

interface Line {
  id: number;
  asked: string;
  said: string;
}

/** A toy with a fixed list of words. Whatever is typed is only looked up in that list and never leaves the page. */
export function Terminal({ answers }: { answers: Readonly<Record<string, string>> }) {
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState('');
  const [back, setBack] = useState(0);
  const count = useRef(0);
  const screen = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (screen.current) screen.current.scrollTop = screen.current.scrollHeight;
  }, [lines]);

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
    playCue(name === 'sudo hire prudvi' ? 'score' : known ? 'tick' : 'refuse');
    setLines((list) => [
      ...list.slice(-19),
      {
        id: ++count.current,
        asked: asked.slice(0, 90),
        said: known ? replies[name]! : `${asked.slice(0, 40)}: not on the list. Try help.`,
      },
    ]);
  };

  return (
    <div className={styles.terminal} data-keys>
      <div className={styles.commands} role="group" aria-label="Commands">
        {NAMES.map((name) => (
          <button key={name} type="button" onClick={() => run(name)}>
            {name}
          </button>
        ))}
      </div>
      <div className={styles.screen} onClick={() => !getSelection()?.toString() && field.current?.focus()}>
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
            maxLength={90}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="help"
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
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
    </div>
  );
}
