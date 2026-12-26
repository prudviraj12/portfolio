'use client';

import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { ShapeId } from './metal/glsl/shapes';
import { watchGrab } from './grab';
import { registerAnchor, updateAnchor, type AnchorOptions } from './runtime/anchors';
import { STAGE_THEMES } from './themes';

interface Props extends AnchorOptions {
  id: string;
  className?: string;
  style?: CSSProperties;
  /** Still image of the metal for visitors without live 3D. */
  poster?: ShapeId | false;
  children?: ReactNode;
}

/**
 * A place in the layout where the metal should be. Purely decorative for assistive technology:
 * whatever the form means must also be written in the page.
 */
export function StageAnchor({ id, className, style, poster, children, ...options }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef<AnchorOptions>(options);
  useLayoutEffect(() => {
    latest.current = options;
  });

  useLayoutEffect(() => {
    if (!ref.current) return;
    return registerAnchor(id, ref.current, latest.current);
  }, [id]);

  const { theme, shape, scale, priority, hidden, ground, rotation, steady, grab, guest } = options;
  useEffect(() => {
    updateAnchor(id, latest.current);
  }, [id, theme, shape, scale, priority, hidden, ground, rotation, steady, grab, guest]);

  useEffect(() => (grab && ref.current ? watchGrab(ref.current) : undefined), [grab]);

  const still = poster === false ? null : (poster ?? shape ?? STAGE_THEMES[theme].shape);
  return (
    <div
      ref={ref}
      className={className}
      style={style}
      data-stage-anchor={id}
      data-grab={grab || undefined}
      aria-hidden="true"
    >
      {still ? (
        /* eslint-disable-next-line @next/next/no-img-element -- a fixed, pre-compressed file that must work without scripts */
        <img
          className="stage-poster"
          src={`/media/metal/${still}.webp`}
          alt=""
          loading={id === 'home' ? 'eager' : 'lazy'}
          decoding="async"
          width={720}
          height={720}
        />
      ) : null}
      {children}
    </div>
  );
}
