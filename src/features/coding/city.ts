import { create } from 'zustand';
import type { Day } from '@/lib/stats';
export const city = create(() => ({ days: [] as Day[], angle: 0.25, selected: 0 }));
export function level(count: number, max: number) {
  return Math.sqrt(count / Math.max(max, 1));
}
