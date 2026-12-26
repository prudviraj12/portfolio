import { useRef } from 'react';
import type { Group } from 'three';
import { getProgress, useAnchoredGroup, useCompiled, useStageFrame } from '@/stage/hooks';
import { stageState } from '@/stage/store';
import type { ProjectKey } from '@/stage/themes';

export function useOpening(key: ProjectKey, update: (root: Group, progress: number, time: number) => void) {
  const ref = useRef<Group>(null);
  useAnchoredGroup(key, ref);
  const ready = useCompiled(ref);
  useStageFrame(({ time }) => {
    const group = ref.current;
    if (!group) return;
    const state = stageState();
    group.visible = ready.current && !state.preview && state.phase === 'idle' && state.route === key;
    if (!group.visible) return;
    const calm = state.motion === 'reduced';
    update(group, calm ? 0 : getProgress(key), calm ? 0 : time);
  });
  return ref;
}
