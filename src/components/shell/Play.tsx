'use client';
import { useState, useRef, useEffect } from 'react';
import { StageAnchor } from '@/stage/StageAnchor';
import { checkCovers } from '@/stage/runtime/covers';
import { stageLoop } from '@/stage/runtime/loop';
import { useStage } from '@/stage/store';
import { stage } from '@/stage/runtime/stage';
import s from './Extras.module.css';
const forms = ['idle', 'heart', 'cube', 'trophy', 'globe', 'drop', 'coin', 'pr'] as const;
export function Playground() {
  const [form, setForm] = useState<(typeof forms)[number]>('idle');
  const [angle, setAngle] = useState(0);
  const start = useRef(0);
  useEffect(() => {
    document.documentElement.dataset.play = 'metal';
    stageLoop.setCovered(false);
    stage.preview(null);
    stageLoop.poke();
    return () => {
      delete document.documentElement.dataset.play;
      checkCovers();
      stageLoop.poke();
    };
  }, []);
  return (
    <>
      <h2>Liquid metal</h2>
      <p>Drag to turn the sculpture or use the slider. Choose a new form mid-turn.</p>
      <div
        className={s.drag}
        onPointerDown={(e) => {
          start.current = e.clientX - angle * 65;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            setAngle((e.clientX - start.current) / 65);
            stageLoop.poke();
          }
        }}
      >
        <StageAnchor
          id="play"
          priority={20}
          theme="home"
          shape={form}
          rotation={[0.16, angle, 0]}
          className={s.metal}
        />
      </div>
      <input
        aria-label="Rotate metal"
        type="range"
        value={angle}
        min={-6.28}
        max={6.28}
        step={0.02}
        onChange={(e) => {
          setAngle(+e.target.value);
          stageLoop.poke();
        }}
      />
      <div>
        {forms.map((f) => (
          <button
            key={f}
            aria-pressed={form === f}
            onClick={() => {
              setForm(f);
              stage.director?.press();
            }}
          >
            {f}
          </button>
        ))}
      </div>
    </>
  );
}
export function Football() {
  const [score, setScore] = useState(0),
    [shots, setShots] = useState(0),
    [aim, setAim] = useState(50),
    [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('Aim for the gold ring.');
  const reduced = useStage((s) => s.motion === 'reduced');
  const target = [23, 72, 40, 82, 54][shots % 5]!,
    wind = [5, -9, 12, -4, 7][shots % 5]!;
  const ball = useRef<SVGCircleElement>(null);
  const pending = useRef(0);
  useEffect(() => () => cancelAnimationFrame(pending.current), []);
  function shoot(x: number) {
    if (busy || !ball.current) return;
    setBusy(true);
    setAim(x);
    const start = performance.now();
    const frame = (now: number) => {
      const t = reduced ? 1 : Math.min(1, (now - start) / 860);
      const px = 50 + (x - 50) * t + wind * t * t;
      const py = 57 - 69 * t + 28 * t * t;
      ball.current?.setAttribute(
        'transform',
        'translate(' + px + ' ' + py + ') scale(' + (1 - 0.52 * t) + ')',
      );
      if (t < 1) {
        pending.current = requestAnimationFrame(frame);
        return;
      }
      const hit = Math.abs(px - target) <= 6;
      if (hit) setScore(score + 1);
      setMessage(hit ? 'Goal!' : 'Missed ' + (px < target ? 'left.' : 'right.'));
      setShots(shots + 1);
      setBusy(false);
    };
    pending.current = requestAnimationFrame(frame);
  }
  return (
    <>
      <h2>Free kick</h2>
      <p role="status">
        {shots ? `${score} of ${shots}. ` : ''}
        {message}
      </p>
      <p>
        Wind from the {wind > 0 ? 'left' : 'right'}, strength {Math.abs(wind)}. Tap the pitch, or aim and
        kick.
      </p>
      <svg
        className={s.pitch}
        viewBox="0 0 100 65"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          shoot(Math.round(((e.clientX - r.left) * 100) / r.width));
        }}
        aria-hidden
      >
        <defs>
          <pattern id="net" width="3" height="3" patternUnits="userSpaceOnUse">
            <path d="M0 3V0H3" fill="none" stroke="#ffffff50" strokeWidth=".3" />
          </pattern>
        </defs>
        <path d="M7 28V4H93V28Z" fill="url(#net)" stroke="white" />
        <path d="M0 29H100 M24 29L5 47H95L76 29" stroke="#ffffff60" fill="none" strokeWidth=".5" />
        <circle cx={target} cy={16} r={6} stroke="#ffcc75" fill="#fec06045" />
        <path d={'M50 57L' + aim + ' 16'} stroke="white" strokeDasharray="1 2" strokeWidth=".4" />
        <circle
          ref={ball}
          transform="translate(50 57)"
          r={4}
          fill="white"
          stroke="#17201d"
          strokeDasharray="3 2"
        />
      </svg>
      <input
        aria-label="Aim"
        type="range"
        value={aim}
        disabled={busy}
        onChange={(e) => setAim(+e.target.value)}
      />
      <button disabled={busy} onClick={() => shoot(aim)}>
        Kick
      </button>
      <button
        disabled={busy}
        onClick={() => {
          setScore(0);
          setShots(0);
          setAim(50);
          setMessage('Aim for the gold ring.');
          ball.current?.setAttribute('transform', 'translate(50 57)');
        }}
      >
        Reset
      </button>
    </>
  );
}
