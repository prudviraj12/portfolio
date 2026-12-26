'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { onPreferences, prefersReducedMotion } from '@/lib/preferences';
import { watchCovers } from './runtime/covers';
import { rememberIntro } from './runtime/stage';
import { detectSupport } from './runtime/support';
import styles from './StageHost.module.css';
import { setStage, useStage } from './store';

const StageCanvas = dynamic(() => import('./StageCanvas'), { ssr: false });

/** Starts live 3D after the page is readable, or leaves the still version in place. */
export function StageHost() {
  const [source, setSource] = useState<HTMLElement | null>(null);
  const mode = useStage((state) => state.mode);

  useEffect(() => {
    const root = document.documentElement;
    const applyMotion = (): void => {
      const reduced = prefersReducedMotion();
      setStage({ motion: reduced ? 'reduced' : 'full' });
      root.dataset.motion = reduced ? 'reduced' : 'full';
    };
    applyMotion();
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    query.addEventListener('change', applyMotion);
    const release = onPreferences(applyMotion);

    const support = detectSupport();
    let slow: number | undefined;
    let begin: number | undefined;
    if (!support.webgl) {
      setStage({ mode: 'static', staticReason: support.reason, intro: 'done' });
      root.dataset.stage = 'static';
      rememberIntro();
    } else {
      slow = window.setTimeout(() => {
        root.dataset.stageSlow = '';
      }, 1500);
      const start = (): void => setSource(document.body);
      /* One frame for the page itself, then the stage. */
      begin = window.requestAnimationFrame(() => window.setTimeout(start, 60));
    }
    const release2 = watchCovers();
    return () => {
      window.clearTimeout(slow);
      if (begin) window.cancelAnimationFrame(begin);
      query.removeEventListener('change', applyMotion);
      release();
      release2();
    };
  }, []);

  return (
    <div className={styles.host} data-stage-canvas aria-hidden="true">
      {source && mode !== 'static' ? <StageCanvas eventSource={source} /> : null}
    </div>
  );
}
