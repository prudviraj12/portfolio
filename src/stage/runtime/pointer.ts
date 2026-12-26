import { stageLoop } from './loop';

/** Shared pointer state in normalised device coordinates. One listener for the whole site. */
export const pointer = {
  x: 0,
  y: 0,
  clientX: -1,
  clientY: -1,
  /** Pixels per second, smoothed. */
  vx: 0,
  vy: 0,
  speed: 0,
  down: false,
  fine: true,
  /** Seconds since the pointer last moved. */
  lastMove: 0,
};

let attached = false;

export function attachPointer(): () => void {
  if (attached) return () => {};
  attached = true;
  pointer.fine = window.matchMedia('(pointer: fine)').matches;
  let lastTime = 0;

  const move = (event: PointerEvent): void => {
    const now = performance.now();
    const elapsed = now - lastTime;
    /* Coming back into the window, or after a pause, there is no movement to measure yet. */
    if (pointer.clientX < 0 || elapsed > 120) pointer.vx = pointer.vy = 0;
    else {
      const share = 1 - Math.exp(-Math.max(elapsed, 1) / 24);
      const seconds = Math.max(elapsed, 4) / 1000;
      pointer.vx += ((event.clientX - pointer.clientX) / seconds - pointer.vx) * share;
      pointer.vy += ((event.clientY - pointer.clientY) / seconds - pointer.vy) * share;
    }
    pointer.speed = Math.hypot(pointer.vx, pointer.vy);
    lastTime = now;
    pointer.clientX = event.clientX;
    pointer.clientY = event.clientY;
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
    pointer.lastMove = now;
    pointer.fine = event.pointerType === 'mouse' || event.pointerType === 'pen';
    stageLoop.touch();
  };
  const down = (event: PointerEvent): void => {
    move(event);
    pointer.down = true;
  };
  const up = (): void => {
    pointer.down = false;
    stageLoop.touch(1600);
    if (!pointer.fine) {
      /* A finger leaves nothing behind. */
      pointer.clientX = -1;
      pointer.clientY = -1;
    }
  };
  const leave = (): void => {
    pointer.clientX = -1;
    pointer.clientY = -1;
    stageLoop.poke();
  };
  const options = { passive: true } as const;
  window.addEventListener('pointermove', move, options);
  window.addEventListener('pointerdown', down, options);
  window.addEventListener('pointerup', up, options);
  window.addEventListener('pointercancel', up, options);
  document.documentElement.addEventListener('pointerleave', leave, options);
  return () => {
    attached = false;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerdown', down);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    document.documentElement.removeEventListener('pointerleave', leave);
  };
}
