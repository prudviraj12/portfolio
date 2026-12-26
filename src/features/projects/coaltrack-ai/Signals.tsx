'use client';

import { useEffect, useState } from 'react';
import { playCue } from '@/audio/player';
import { stageLoop } from '@/stage/hooks';
import { lamp } from './lamp';
import { SEVERITIES, type Severity as Level } from './risk';
import { Severity } from './Severity';
import styles from './Signals.module.css';

/** The scale as four signal lamps. Press one and every lamp down here shows that level. Press it again to let go. */
export function Signals() {
  const [level, setLevel] = useState<Level | null>(null);
  useEffect(() => {
    lamp.signal = level;
    stageLoop.poke(900);
    return () => {
      lamp.signal = null;
    };
  }, [level]);
  return (
    <div className={styles.signals}>
      <ul role="list" aria-label="The scale used on this page">
        {SEVERITIES.map((entry) => (
          <li key={entry}>
            <button
              type="button"
              data-signal={entry}
              aria-pressed={level === entry}
              onClick={() => {
                setLevel(level === entry ? null : entry);
                playCue('tick');
              }}
            >
              <Severity level={entry} />
            </button>
          </li>
        ))}
      </ul>
      <p>Press one, and the lamps down here take that level.</p>
    </div>
  );
}
