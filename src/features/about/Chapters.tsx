'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Profile } from '@/content/schema';
import { playCue } from '@/audio/player';
import { photoSource, SAMPLE_PHOTOS } from '@/features/projects/gallery-organizer/photos';
import { easeInOutCubic, lerp, seeded, smoothstep } from '@/lib/math';
import { stageLoop, useScrollProgress } from '@/stage/hooks';
import { StageLink } from '@/stage/navigation';
import { StageMarker } from '@/stage/StageMarker';
import { useStage } from '@/stage/store';
import { fallen, kick, resting, standing, step, type Pitch } from './pitch';
import styles from './Chapters.module.css';

type Part = Profile['story'][number];

/** Where each picture lies at first: across and down in percent of the window, turn, and width. */
const SCATTER: Record<string, readonly [number, number, number, number]> = {
  lake: [14, 17, -8, 21],
  whiteboard: [83, 80, 5, 20],
  football: [88, 27, 9, 12],
  notes: [30, 84, -6, 13],
  kites: [7, 60, 7, 12],
  'question-paper': [66, 13, -4, 12],
  cake: [48, 88, 4, 11],
  textbook: [94, 58, -9, 12],
  rain: [40, 9, 6, 11],
  diagram: [15, 90, 8, 17],
};

/** Notes and memories lie mixed around the words. While reading on, the notes gather and the memories let go. */
function Notes({ part }: { part: Part }) {
  const root = useRef<HTMLElement>(null);
  const apply = useCallback((value: number) => {
    const nodes = root.current?.querySelectorAll<HTMLElement>('[data-photo]');
    if (!nodes) return;
    const { innerWidth, innerHeight } = window;
    const wide = innerWidth > innerHeight;
    const t = easeInOutCubic(smoothstep(0.18, 0.82, value));
    let note = 0;
    nodes.forEach((node) => {
      const [x, y, turn] = SCATTER[node.dataset.photo!]!;
      const study = node.dataset.kind === 'study';
      const at = study ? note++ : 0;
      /* The notes end up in one straight row below the words. The memories drift out of the picture. */
      const to = study
        ? {
            x: 50 + (at - 2) * (wide ? 13 : 17),
            y: wide ? 79 : 74,
            turn: 0,
            scale: wide ? 0.82 : 0.95,
            fade: 1,
          }
        : { x: 50 + (x - 50) * 1.75, y: 50 + (y - 50) * 1.7, turn: turn * 1.8, scale: 1.1, fade: 0.25 };
      node.style.transform = `translate3d(${((lerp(x, to.x, t) / 100) * innerWidth).toFixed(1)}px, ${((lerp(y, to.y, t) / 100) * innerHeight).toFixed(1)}px, 0) translate(-50%, -50%) rotate(${lerp(turn, to.turn, t).toFixed(2)}deg) scale(${lerp(1, to.scale, t).toFixed(3)})`;
      node.style.opacity = lerp(1, to.fade, t).toFixed(3);
    });
    root.current?.style.setProperty('--sorted', t.toFixed(3));
  }, []);
  useScrollProgress('about-notes', root, { start: 'top top', end: 'bottom bottom', onChange: apply });
  return (
    <section ref={root} className={styles.notes} aria-labelledby="about-notes" data-part="notes">
      <div className={styles.pin}>
        {SAMPLE_PHOTOS.map((photo) => (
          /* eslint-disable-next-line @next/next/no-img-element -- pre-compressed files, moved on every frame */
          <img
            key={photo.id}
            data-photo={photo.id}
            data-kind={photo.kind}
            src={photoSource(photo.id, true)}
            width={photo.width}
            height={photo.height}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            style={{ '--wide': SCATTER[photo.id]![3] } as React.CSSProperties}
          />
        ))}
        <div className={styles.words}>
          <h3 id="about-notes">{part.title}</h3>
          <p>{part.body}</p>
          <StageLink href="/projects/gallery-organizer">See Gallery Organizer</StageLink>
        </div>
      </div>
    </section>
  );
}

interface Neuron {
  x: number;
  y: number;
  layer: number;
  glow: number;
  to: { index: number; weight: number }[];
}
const LAYERS = [5, 7, 8, 7, 4];
function wire(): Neuron[] {
  const random = seeded(12);
  const net: Neuron[] = LAYERS.flatMap((count, layer) =>
    Array.from({ length: count }, (_, i) => ({
      x: 0.05 + (0.9 * layer) / (LAYERS.length - 1) + (random() - 0.5) * 0.09,
      y: 0.08 + (0.84 * (i + 0.5)) / count + (random() - 0.5) * 0.08,
      layer,
      glow: 0,
      to: [],
    })),
  );
  net.forEach((neuron) => {
    net.forEach((other, index) => {
      if (other.layer === neuron.layer + 1 && random() < 0.62) neuron.to.push({ index, weight: random() });
    });
    neuron.to.sort((a, b) => b.weight - a.weight);
  });
  return net;
}

/** Touch a point, and what it knows travels on through the strongest connections. */
function Curious({ part }: { part: Part }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const calm = useStage((state) => state.motion === 'reduced');
  const spark = useRef<(x: number, y: number) => void>(() => {});

  useEffect(() => {
    const surface = canvas.current;
    const g = surface?.getContext('2d');
    if (!surface || !g) return;
    const net = wire();
    let signals: { from: number; to: number; t: number; power: number }[] = [];
    let frame = 0;
    let last = 0;
    const size = { width: 0, height: 0 };

    const draw = (): void => {
      const { width, height } = size;
      g.clearRect(0, 0, width, height);
      const at = (n: Neuron): [number, number] => [n.x * width, n.y * height];
      for (const neuron of net)
        for (const { index, weight } of neuron.to) {
          const [ax, ay] = at(neuron);
          const [bx, by] = at(net[index]!);
          g.strokeStyle = `rgba(226,228,234,${(0.05 + weight * 0.13 + Math.min(neuron.glow, net[index]!.glow) * 0.6).toFixed(3)})`;
          g.lineWidth = 0.6 + weight * 0.9;
          g.beginPath();
          g.moveTo(ax, ay);
          g.bezierCurveTo((ax + bx) / 2, ay, (ax + bx) / 2, by, bx, by);
          g.stroke();
        }
      for (const { from, to, t, power } of signals) {
        const [ax, ay] = at(net[from]!);
        const [bx, by] = at(net[to]!);
        const mx = (ax + bx) / 2;
        for (let i = 0; i < 7; i++) {
          const k = t - i * 0.028;
          if (k <= 0 || k >= 1) continue;
          const u = 1 - k;
          const x = u ** 3 * ax + 3 * u * u * k * mx + 3 * u * k * k * mx + k ** 3 * bx;
          const y = u ** 3 * ay + 3 * u * u * k * ay + 3 * u * k * k * by + k ** 3 * by;
          g.fillStyle = `rgba(255,255,255,${(power * (1 - i / 7)).toFixed(3)})`;
          g.beginPath();
          g.arc(x, y, 3.4 * power * (1 - i * 0.1), 0, 7);
          g.fill();
        }
      }
      for (const neuron of net) {
        const [x, y] = at(neuron);
        if (neuron.glow > 0.02) {
          const halo = g.createRadialGradient(x, y, 0, x, y, 34);
          halo.addColorStop(0, `rgba(255,255,255,${(neuron.glow * 0.5).toFixed(3)})`);
          halo.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = halo;
          g.fillRect(x - 34, y - 34, 68, 68);
        }
        g.fillStyle = `rgba(255,255,255,${(0.34 + neuron.glow * 0.66).toFixed(3)})`;
        g.beginPath();
        g.arc(x, y, 3 + neuron.glow * 4, 0, 7);
        g.fill();
      }
    };
    const fire = (index: number, power: number): void => {
      const neuron = net[index]!;
      neuron.glow = Math.max(neuron.glow, power);
      if (power < 0.2) return;
      for (const { index: to, weight } of neuron.to.slice(0, 2))
        signals.push({ from: index, to, t: 0, power: power * (0.72 + weight * 0.22) });
    };
    const tick = (now: number): void => {
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      const arrived = signals.filter((signal) => signal.t + dt * 2.1 >= 1);
      signals = signals.filter((signal) => signal.t + dt * 2.1 < 1);
      for (const signal of signals) signal.t += dt * 2.1;
      for (const signal of arrived) fire(signal.to, signal.power);
      for (const neuron of net) neuron.glow *= Math.exp(-1.15 * dt);
      draw();
      frame = signals.length || net.some((neuron) => neuron.glow > 0.02) ? requestAnimationFrame(tick) : 0;
    };
    const wake = (): void => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    spark.current = (x, y) => {
      let best = 0;
      let near = Infinity;
      net.forEach((neuron, i) => {
        const away = Math.hypot(neuron.x * size.width - x, neuron.y * size.height - y);
        if (away < near) [best, near] = [i, away];
      });
      if (near > 120 || net[best]!.glow > 0.55) return;
      if (calm) {
        /* The finished path at once: everything the point leads to. */
        net.forEach((neuron) => (neuron.glow = 0));
        let reached = [best];
        while (reached.length) {
          reached.forEach((i) => (net[i]!.glow = 0.9));
          reached = reached.flatMap((i) => net[i]!.to.slice(0, 2).map((link) => link.index));
        }
        draw();
        return;
      }
      fire(best, 1);
      wake();
    };
    const resize = (): void => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      size.width = surface.clientWidth;
      size.height = surface.clientHeight;
      surface.width = size.width * ratio;
      surface.height = size.height * ratio;
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(surface);
    /* One signal as a greeting, when the picture has come into view. */
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry!.isIntersecting) return;
        spark.current(net[1]!.x * size.width, net[1]!.y * size.height);
        seen.disconnect();
      },
      { threshold: 0.6 },
    );
    seen.observe(surface);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      seen.disconnect();
    };
  }, [calm]);

  const point = (event: React.PointerEvent<HTMLElement>): void => {
    const box = canvas.current?.getBoundingClientRect();
    if (box) spark.current(event.clientX - box.left, event.clientY - box.top);
  };
  return (
    <section
      className={styles.curious}
      aria-labelledby="about-ai"
      data-part="ai"
      onPointerMove={point}
      onPointerDown={point}
    >
      <canvas ref={canvas} aria-hidden="true" />
      <div>
        <h3 id="about-ai">{part.title}</h3>
        <p>{part.body}</p>
      </div>
    </section>
  );
}

const SYMBOLS = ['{', '</>', ';', '( )', '}'];

/** A real kick. The ball rolls, and the code that stands in its way falls over. */
function Football({ part }: { part: Part }) {
  const field = useRef<HTMLDivElement>(null);
  const pitch = useRef<Pitch | null>(null);
  const frame = useRef(0);
  const [down, setDown] = useState(0);
  const [busy, setBusy] = useState(false);
  const calm = useStage((state) => state.motion === 'reduced');

  const measure = useCallback((): { radius: number; end: number; pitch: Pitch } | null => {
    const box = field.current;
    const ball = box?.querySelector<HTMLElement>('[data-ball]');
    if (!box || !ball) return null;
    const radius = ball.offsetWidth / 2;
    const start = ball.offsetLeft + radius;
    const places = [...box.querySelectorAll<HTMLElement>('[data-pin]')].map((pin) => ({
      x: (pin.offsetLeft + pin.offsetWidth / 2 - start) / radius,
      width: pin.offsetWidth / radius,
      height: pin.offsetHeight / radius,
    }));
    return { radius, end: (box.clientWidth - start - radius) / radius, pitch: standing(places) };
  }, []);
  const show = useCallback((state: Pitch, from: Pitch, radius: number) => {
    const box = field.current;
    if (!box) return;
    box.querySelector<HTMLElement>('[data-ball]')!.style.transform =
      `translate3d(${(state.x * radius).toFixed(1)}px, ${(-state.y * radius).toFixed(1)}px, 0)`;
    box.querySelectorAll<HTMLElement>('[data-pin]').forEach((pin, i) => {
      const { x, lean } = state.pins[i]!;
      pin.style.transform = `translate3d(${((x - from.pins[i]!.x) * radius).toFixed(1)}px, 0, 0) rotate(${lean.toFixed(4)}rad)`;
    });
    stageLoop.poke(120);
  }, []);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const reset = (): void => {
    cancelAnimationFrame(frame.current);
    const now = measure();
    pitch.current = null;
    setDown(0);
    setBusy(false);
    field.current?.querySelectorAll<HTMLElement>('[data-pin], [data-ball]').forEach((node) => {
      node.style.transform = '';
    });
    if (now) stageLoop.poke();
  };
  const shoot = (): void => {
    if (busy) return;
    /* Whoever kicks again starts from the same spot, at what is still standing. */
    const now = measure();
    if (!now) return;
    let state = kick(pitch.current ?? now.pitch);
    const finish = (): void => {
      pitch.current = state;
      setDown(fallen(state));
      setBusy(false);
    };
    playCue('kick');
    if (calm) {
      for (let t = 0; t < 12 && !(t > 0.5 && resting(state)); t += 1 / 120)
        state = step(state, 1 / 120, now.end);
      show(state, now.pitch, now.radius);
      finish();
      return;
    }
    setBusy(true);
    let last = performance.now();
    let hits = fallen(state);
    const tick = (time: number): void => {
      const steps = Math.min(6, Math.max(1, Math.round((time - last) / (1000 / 120))));
      last = time;
      for (let i = 0; i < steps; i++) state = step(state, 1 / 120, now.end);
      show(state, now.pitch, now.radius);
      if (fallen(state) > hits) {
        hits = fallen(state);
        setDown(hits);
        playCue('tick');
      }
      if (resting(state)) finish();
      else frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  return (
    <section className={styles.football} aria-labelledby="about-football" data-part="football">
      <div className={styles.title}>
        <h3 id="about-football">{part.title}</h3>
        <p>{part.body}</p>
        <div className={styles.actions}>
          <button type="button" onClick={shoot} aria-disabled={busy}>
            Kick the ball
          </button>
          {down ? (
            <button type="button" onClick={reset}>
              Set them up again
            </button>
          ) : null}
          {down === SYMBOLS.length ? (
            <button type="button" onClick={() => window.dispatchEvent(new Event('pr:football'))}>
              Take a free kick
            </button>
          ) : null}
        </div>
        <p role="status" className="visually-hidden">
          {down && !busy ? `${down} of ${SYMBOLS.length} symbols fell over.` : ''}
        </p>
      </div>
      <div ref={field} className={styles.field} aria-hidden="true" data-goal-line>
        {/* A click on the ball itself does the same as the button. */}
        <div data-ball className={styles.ball} onClick={shoot}>
          <StageMarker id="football" className={styles.marker} />
        </div>
        {SYMBOLS.map((symbol) => (
          <span key={symbol} data-pin>
            {symbol}
          </span>
        ))}
      </div>
    </section>
  );
}

const CHAPTERS = { notes: Notes, ai: Curious, football: Football } as const;

export function Chapters({ story }: { story: Profile['story'] }) {
  return story.map((part) => {
    const Chapter = (CHAPTERS as Partial<Record<string, (typeof CHAPTERS)[keyof typeof CHAPTERS]>>)[part.id];
    return Chapter ? (
      <Chapter key={part.id} part={part} />
    ) : (
      <section key={part.id} className={styles.plain}>
        <h3>{part.title}</h3>
        <p>{part.body}</p>
      </section>
    );
  });
}
