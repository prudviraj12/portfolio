'use client';

import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { registerMarker } from './runtime/anchors';

/**
 * An empty element that tells a scene where to draw something. Unlike `StageAnchor` it does not claim the
 * metal. Read it in a scene with `placeOf(id)` or `useAnchoredGroup(id, group)`.
 */
export function StageMarker({
  id,
  className,
  style,
}: {
  id: string;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    return registerMarker(id, ref.current);
  }, [id]);
  return <div ref={ref} className={className} style={style} data-stage-marker={id} aria-hidden="true" />;
}
