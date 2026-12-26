'use client';

import { gsap } from 'gsap';
import { useCallback, useEffect, useRef, useState } from 'react';
import { setProgress, stageLoop } from '@/stage/hooks';
import { StageMarker } from '@/stage/StageMarker';
import { useStage } from '@/stage/store';
import { between, mixedLayout, sortedLayout } from './layout';
import { Photo } from './Photo';
import { SAMPLE_PHOTOS } from './photos';
import styles from './Roll.module.css';

const describe = (value: number): string => {
  const documents = SAMPLE_PHOTOS.filter((photo) => photo.kind === 'study').length;
  if (value <= 2) return 'Before: all mixed together';
  if (value >= 98)
    return `After: ${documents} documents apart from ${SAMPLE_PHOTOS.length - documents} memories`;
  return 'On the way';
};

/** Before and after are the same ten pictures. The slider moves them between both, so nothing is ever swapped. */
export function Roll({ title }: { title: string }) {
  const area = useRef<HTMLDivElement>(null);
  const archive = useRef<HTMLParagraphElement>(null);
  const memories = useRef<HTMLParagraphElement>(null);
  const shown = useRef({ amount: 0 });
  const [value, setValue] = useState(0);
  const calm = useStage((state) => state.motion === 'reduced');

  const arrange = useCallback(() => {
    const box = area.current;
    if (!box || !archive.current || !memories.current) return;
    const { clientWidth: width, clientHeight: height } = box;
    const gap = width < 640 ? 6 : 12;
    const mixed = mixedLayout(width, height, gap);
    const sorted = sortedLayout(width, height, gap, 34);
    const { amount } = shown.current;
    box.querySelectorAll<HTMLElement>('[data-thumb]').forEach((node, i, all) => {
      const id = node.dataset.thumb!;
      const place = between(mixed.get(id)!, sorted.boxes.get(id)!, amount, i, all.length);
      node.style.transform = `translate3d(${place.x.toFixed(2)}px, ${place.y.toFixed(2)}px, 0)`;
      node.style.width = `${place.width.toFixed(2)}px`;
      node.style.height = `${place.height.toFixed(2)}px`;
    });
    for (const [label, at] of [
      [archive.current, sorted.archive],
      [memories.current, sorted.memories],
    ] as const) {
      label.style.transform = `translate3d(${at.x}px, ${at.y}px, 0)`;
      label.style.opacity = String(Math.max(0, (amount - 0.72) / 0.28));
    }
    box.dataset.placed = 'true';
    /* The photographs in the room behind part together with these ten. */
    setProgress('gallery-parted', amount);
    stageLoop.poke();
  }, []);

  useEffect(() => {
    const box = area.current;
    if (!box) return;
    const observer = new ResizeObserver(arrange);
    observer.observe(box);
    return () => observer.disconnect();
  }, [arrange]);
  useEffect(() => {
    const target = shown.current;
    return () => {
      gsap.killTweensOf(target);
      setProgress('gallery-parted', 0);
    };
  }, []);

  const move = (next: number, seconds: number): void => {
    setValue(next);
    gsap.to(shown.current, {
      amount: next / 100,
      duration: calm ? 0 : seconds,
      ease: seconds > 0.5 ? 'power2.inOut' : 'power2.out',
      overwrite: true,
      onUpdate: arrange,
      onComplete: arrange,
    });
  };

  return (
    <section className={styles.roll} aria-labelledby="problem">
      <StageMarker id="gallery-glass" className={styles.glass} />
      <h2 id="problem">{title}</h2>
      <div ref={area} className={styles.area}>
        <p ref={archive} className={styles.place} aria-hidden="true">
          Study archive
        </p>
        <p ref={memories} className={styles.place} aria-hidden="true">
          Memories
        </p>
        {SAMPLE_PHOTOS.map((photo) => (
          <div key={photo.id} data-thumb={photo.id} className={styles.thumb}>
            <Photo photo={photo} />
          </div>
        ))}
      </div>
      <div className={styles.control}>
        <button type="button" onClick={() => move(0, 0.9)} aria-pressed={value <= 2}>
          Mixed
        </button>
        <input
          type="range"
          min={0}
          max={100}
          value={value}
          onChange={(event) => move(event.target.valueAsNumber, 0.22)}
          aria-label="Sort the gallery"
          aria-valuetext={describe(value)}
          style={{ '--value': `${value}%` } as React.CSSProperties}
        />
        <button type="button" onClick={() => move(100, 1.1)} aria-pressed={value >= 98}>
          Sorted
        </button>
        <p className="visually-hidden" role="status">
          {value <= 2 || value >= 98 ? describe(value) : ''}
        </p>
      </div>
    </section>
  );
}
