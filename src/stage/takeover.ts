'use client';

import { useEffect, useRef, type RefObject } from 'react';
import type { ShapeId } from './metal/glsl/shapes';
import { damp } from '@/lib/math';
import { useStageFrame } from './hooks';
import { stageLoop } from './runtime/loop';
import { stage } from './runtime/stage';
import { stageState } from './store';

interface Options {
  /** Form the metal has when the scene's own object is drawn in exactly the same place. */
  shape: ShapeId;
  /** From `useCompiled`. Nothing is exchanged before the object can be drawn without a stall. */
  ready: RefObject<boolean>;
  /** Asked every frame. Return false to give the place back to the metal, for example after scrolling on. */
  wanted?: () => boolean;
  /** `peel` dissolves the metal's skin off the object, `cut` swaps within one frame. */
  how?: 'peel' | 'cut';
}

/**
 * A detailed object takes over from the metal, and gives back in time for the next journey.
 *
 * The metal arrives as `shape`. As soon as it has settled, its skin comes off and the scene's object stands
 * there instead. When the visitor leaves, the metal is back in the same frame and travels on from there.
 * Returns a value that eases from 0 (metal) to 1 (object). Hide the object while it is 0, and copy
 * `stage.director.transform` every frame while it is below 1, so both sit in exactly the same pose.
 */
export function useTakeover({ shape, ready, wanted, how = 'peel' }: Options): RefObject<number> {
  const amount = useRef(0);
  const owns = useRef(false);

  useEffect(
    () => () => {
      /* The next page decides what the metal does. Only make sure that it is not left invisible. */
      if (owns.current && stageState().phase !== 'arriving') stage.director?.setPresence(true, 'cut');
      owns.current = false;
      amount.current = 0;
    },
    [],
  );

  useStageFrame(({ dt }) => {
    const { director } = stage;
    if (!director) return;
    const { phase, motion } = stageState();
    const leaving = phase === 'departing';
    const may = ready.current && !leaving && (wanted?.() ?? true);
    if (owns.current && !may) {
      owns.current = false;
      amount.current = 0;
      if (!leaving) director.setPresence(true, 'cut');
      return;
    }
    if (!owns.current && may && director.shape === shape && !director.morphing && director.travel < 0.03) {
      owns.current = true;
      director.setPresence(false, motion === 'reduced' ? 'cut' : how);
      if (motion === 'reduced' || how === 'cut') amount.current = 1;
    }
    if (owns.current && amount.current < 1) {
      amount.current = Math.min(1, damp(amount.current, 1.04, 4.2, dt));
      stageLoop.poke();
    }
  });
  return amount;
}

