'use client';

import { useCallback, useRef } from 'react';
import { smoothstep } from '@/lib/math';
import { useScrollProgress } from '@/stage/hooks';
import { Photo } from './Photo';
import { SAMPLE_PHOTOS } from './photos';
import styles from './Leaving.module.css';

/** The page was the phone's screen all along. At the end it becomes small again, now in order. */
export function Leaving() {
  const root = useRef<HTMLDivElement>(null);
  const apply = useCallback((value: number) => {
    root.current?.style.setProperty('--out', smoothstep(-0.12, 0.82, value).toFixed(4));
  }, []);
  useScrollProgress('gallery-leaving', root, { start: 'top top', end: 'bottom bottom', onChange: apply });
  return (
    <div ref={root} className={styles.leaving} aria-hidden="true">
      <div className={styles.pin}>
        <div className={styles.phone}>
          <div className={styles.screen}>
            {(['study', 'memory'] as const).map((kind) => (
              <div key={kind}>
                <p>{kind === 'study' ? 'Study archive' : 'Memories'}</p>
                <div className={styles.grid}>
                  {SAMPLE_PHOTOS.filter((photo) => photo.kind === kind).map((photo) => (
                    <Photo key={photo.id} photo={photo} silent />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
