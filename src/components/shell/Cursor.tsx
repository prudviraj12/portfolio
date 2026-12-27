'use client';

import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { damp } from '@/lib/math';
import { prefersReducedMotion } from '@/lib/preferences';
import styles from './Cursor.module.css';

const TEXT =
  'input, textarea, select, [contenteditable], p, h1, h2, h3, h4, li, dd, dt, td, th, code, pre, label, figcaption, blockquote';
const TARGET = 'a, button, [role="button"], [role="switch"], [role="tab"], [data-magnetic]';

/**
 * A companion to the native cursor on fine pointers. It never replaces it. The ring is pulled towards
 * controls and wraps around them, takes the accent of the section, and withdraws over text and forms.
 */
export function Cursor() {
  const ring = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ring.current;
    if (!node || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    let x = -100;
    let y = -100;
    let targetX = x;
    let targetY = y;
    let width = 30;
    let height = 30;
    let radius = 15;
    let opacity = 0;
    let wanted = { width: 30, height: 30, radius: 15, opacity: 0 };
    let hugging: HTMLElement | null = null;
    let running = false;
    let idleAt = 0;

    const frame = (): void => {
      const dt = Math.min(gsap.ticker.deltaRatio() / 60, 0.05);
      /* Its own click may have removed the control or put it away. Look again at what lies under the pointer. */
      if (hugging && (!hugging.isConnected || hugging.closest('[inert]')))
        consider(document.elementFromPoint(targetX, targetY));
      if (hugging) {
        const box = hugging.getBoundingClientRect();
        /* Magnetic: rests on the control, leaning a little towards the pointer. */
        const lean = 0.12;
        const cx = box.left + box.width / 2;
        const cy = box.top + box.height / 2;
        x = damp(x, cx + (targetX - cx) * lean, 18, dt);
        y = damp(y, cy + (targetY - cy) * lean, 18, dt);
      } else {
        x = damp(x, targetX, 22, dt);
        y = damp(y, targetY, 22, dt);
      }
      width = damp(width, wanted.width, 16, dt);
      height = damp(height, wanted.height, 16, dt);
      radius = damp(radius, wanted.radius, 16, dt);
      opacity = damp(opacity, wanted.opacity, 14, dt);
      node.style.transform = `translate3d(${(x - width / 2).toFixed(1)}px, ${(y - height / 2).toFixed(1)}px, 0)`;
      node.style.width = `${width.toFixed(1)}px`;
      node.style.height = `${height.toFixed(1)}px`;
      node.style.borderRadius = `${radius.toFixed(1)}px`;
      node.style.opacity = opacity.toFixed(3);
      if (performance.now() > idleAt) {
        running = false;
        gsap.ticker.remove(frame);
      }
    };
    /* It comes to rest on a control as well. Moving, pressing and scrolling wake it up again. */
    const wake = (): void => {
      idleAt = performance.now() + 700;
      if (!running && !prefersReducedMotion()) {
        running = true;
        gsap.ticker.add(frame);
      }
    };

    /** Decides what the ring should be over this element. */
    const consider = (element: Element | null): void => {
      const control = element?.closest<HTMLElement>(TARGET) ?? null;
      const field = element?.closest('input, textarea, select, [contenteditable], [data-native-cursor]');
      const box = control?.getBoundingClientRect();
      if (field) {
        hugging = null;
        wanted = { width: 30, height: 30, radius: 15, opacity: 0 };
      } else if (control && box && box.width < 460 && box.height < 130) {
        hugging = control;
        const style = getComputedStyle(control);
        const corner = parseFloat(style.borderTopLeftRadius) || 10;
        wanted = {
          width: box.width + 10,
          height: box.height + 10,
          radius: Math.min(corner + 5, (box.height + 10) / 2),
          opacity: 1,
        };
      } else {
        hugging = null;
        const overText = element?.closest(TEXT);
        const shape = document.documentElement.dataset.cursor;
        const size = shape === 'lens' ? 64 : shape === 'lamp' ? 84 : 30;
        wanted = overText
          ? { width: 14, height: 14, radius: 7, opacity: 0 }
          : { width: size, height: size, radius: shape === 'cell' ? 4 : size / 2, opacity: 0.85 };
      }
    };
    const move = (event: PointerEvent): void => {
      if (event.pointerType === 'touch') return;
      targetX = event.clientX;
      targetY = event.clientY;
      consider(event.target instanceof Element ? event.target : null);
      wake();
    };
    /* While the page scrolls the pointer rests, but what lies under it changes. */
    let looking = 0;
    const scrolled = (): void => {
      if (looking || targetX < 0) return;
      looking = requestAnimationFrame(() => {
        looking = 0;
        consider(document.elementFromPoint(targetX, targetY));
        wake();
      });
    };
    const hide = (): void => {
      hugging = null;
      wanted = { ...wanted, opacity: 0 };
      wake();
    };
    const down = (): void => {
      wanted = { ...wanted, width: wanted.width * 0.86, height: wanted.height * 0.86 };
      wake();
    };

    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerdown', down, { passive: true });
    window.addEventListener('pointerup', move, { passive: true });
    window.addEventListener('scroll', scrolled, { passive: true });
    document.documentElement.addEventListener('pointerleave', hide);
    return () => {
      gsap.ticker.remove(frame);
      cancelAnimationFrame(looking);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', move);
      window.removeEventListener('scroll', scrolled);
      document.documentElement.removeEventListener('pointerleave', hide);
    };
  }, []);

  return <div ref={ring} className={styles.ring} aria-hidden="true" data-cursor-companion />;
}
