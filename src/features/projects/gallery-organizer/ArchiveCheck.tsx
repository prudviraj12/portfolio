'use client';

import { useEffect, useRef, useState } from 'react';
import { useStage } from '@/stage/store';
import {
  check,
  contents,
  copyAgain,
  damage,
  doubts,
  expected,
  readBack,
  send,
  verified,
  type Library,
} from './library';
import { Photo } from './Photo';
import styles from './ArchiveCheck.module.css';

const list = (names: string[]): string =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** Before the archive is trusted, every file in it is read back and compared with its original. */
export function ArchiveCheck({
  library,
  onChange,
  say,
}: {
  library: Library;
  onChange: (next: Library) => void;
  say: (text: string) => void;
}) {
  const files = contents(library, 'archive');
  const misplaced = doubts(library, 'archive');
  const left = doubts(library, 'memories');
  const [reading, setReading] = useState<number | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const calm = useStage((state) => state.motion === 'reduced');
  const latest = useRef({ library, onChange, say });
  useEffect(() => {
    latest.current = { library, onChange, say };
  });
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  /* One file after the other, at a pace that can be followed. */
  useEffect(() => {
    if (reading === null) return;
    const timer = window.setTimeout(
      () => {
        const now = latest.current;
        const file = contents(now.library, 'archive')[reading];
        const next = file ? check(now.library, file.id) : now.library;
        now.onChange(next);
        const all = contents(next, 'archive');
        if (reading + 1 < all.length) setReading(reading + 1);
        else {
          setReading(null);
          const bad = all.filter((photo) => next.checks[photo.id] === 'damaged').length;
          now.say(
            bad
              ? `Check finished. ${bad} of ${all.length} files does not match its original.`
              : `Check finished. All ${all.length} files match their originals.`,
          );
        }
      },
      calm ? 0 : 420,
    );
    return () => window.clearTimeout(timer);
  }, [reading, calm]);

  const busy = reading !== null;
  const trusted = verified(library);
  const candidate = files.find((file) => !library.damaged.includes(file.id));

  return (
    <div className={styles.check}>
      <h3 ref={heading} tabIndex={-1}>
        {trusted ? 'The archive can be trusted' : 'Check the archive'}
      </h3>
      {files.length ? (
        <>
          <p>
            {trusted
              ? 'Every file was read back and matches its original.'
              : 'Each file is read back and compared with the fingerprint of its original. Damage one first to see what happens.'}
          </p>
          <ul role="list" className={styles.files}>
            {files.map((file, i) => {
              const result = library.checks[file.id];
              const active = reading === i;
              return (
                <li key={file.id} data-result={active ? 'reading' : (result ?? 'open')}>
                  <Photo photo={file} silent />
                  <span className={styles.name}>
                    {file.name}
                    <small>
                      {active ? (
                        'Reading'
                      ) : result === 'intact' ? (
                        <>
                          Matches <code>{expected(file.id)}</code>
                        </>
                      ) : result === 'damaged' ? (
                        <>
                          Damaged. Expected <code>{expected(file.id)}</code>, read{' '}
                          <code>{readBack(library, file.id)}</code>
                        </>
                      ) : misplaced.includes(file) ? (
                        'This looks like a memory'
                      ) : (
                        'Not checked yet'
                      )}
                    </small>
                  </span>
                  {result === 'damaged' ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        onChange(copyAgain(library, file.id));
                        say(`${file.name} was copied again from the original and matches now.`);
                      }}
                    >
                      Copy it again
                      <span className="visually-hidden">: {file.name}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        onChange(send(library, file.id, 'memories'));
                        say(`${file.name} is back among the memories.`);
                      }}
                    >
                      Bring back
                      <span className="visually-hidden"> {file.name}</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <p className={styles.actions}>
            <button
              type="button"
              className={styles.run}
              disabled={busy || trusted}
              onClick={() => {
                setReading(0);
                say('Checking the archive.');
              }}
            >
              {busy ? 'Checking' : 'Check every file'}
            </button>
            <button
              type="button"
              disabled={busy || !candidate || library.damaged.length > 0}
              onClick={() => {
                const target = files[Math.floor(files.length / 2)] ?? candidate;
                if (!target) return;
                onChange(damage(library, target.id));
                say('One copy in the archive was damaged. Its original is untouched.');
              }}
            >
              {library.damaged.length ? 'One file is damaged' : 'Damage one file'}
            </button>
          </p>
        </>
      ) : (
        <p>There is nothing in the archive. All ten pictures stayed with the memories.</p>
      )}
      {left.length ? (
        <p className={styles.left}>
          Still among the memories: {list(left.map((photo) => photo.name.toLowerCase()))}.{' '}
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onChange(send(library, left[0]!.id, 'archive'));
              say(`${left[0]!.name} was sent to the archive.`);
            }}
          >
            Send {left.length > 1 ? `“${left[0]!.name.toLowerCase()}”` : 'it'} to the archive
          </button>
        </p>
      ) : null}
    </div>
  );
}
