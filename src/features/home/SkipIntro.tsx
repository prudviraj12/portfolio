'use client';

import { useEffect } from 'react';
import { stage } from '@/stage/runtime/stage';
import { useStage } from '@/stage/store';
import styles from './HomePage.module.css';

/** The first visit animation never holds anything back: a press, a key or this button ends it at once. */
export function SkipIntro() {
  const playing = useStage((state) => state.intro === 'playing');

  useEffect(() => {
    if (!playing) return;
    const skip = (): void => stage.skipIntro();
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') skip();
    };
    window.addEventListener('pointerdown', skip);
    window.addEventListener('wheel', skip, { passive: true });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', skip);
      window.removeEventListener('wheel', skip);
      window.removeEventListener('keydown', onKey);
    };
  }, [playing]);

  if (!playing) return null;
  return (
    <button type="button" className={styles.skip} onClick={() => stage.skipIntro()}>
      Skip intro
    </button>
  );
}
