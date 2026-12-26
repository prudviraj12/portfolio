'use client';
import { useState } from 'react';
import type { ProjectViewProps } from '../registry';
import { Opening, Story } from '../shared/Story';
import ui from '../shared/Story.module.css';
import { queue, actions, samples, rate, price, move } from './queue';
import s from './Print.module.css';
function Artwork({ index, colour }: { index: number; colour: boolean }) {
  return (
    <svg viewBox="0 0 240 320" aria-hidden className={s.art}>
      <defs>
        <pattern id="dots" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
          <circle cx="2" cy="2" r="1.45" />
        </pattern>
      </defs>
      <path fill="#fffdf5" d="M0 0h240v320H0z" />
      <g fill={colour ? '#2347d8' : 'url(#dots)'}>
        {index === 0 ? (
          <>
            <circle cx="126" cy="150" r="90" />
            <circle cx="95" cy="135" r="70" fill="#fffdf5" />
            <circle cx="60" cy="114" r="50" />
          </>
        ) : index === 1 ? (
          Array.from({ length: 25 }, (_, i) => (
            <rect
              key={i}
              x={20 + (i % 5) * 40}
              y={22 + Math.floor(i / 5) * 40}
              width="39"
              height="39"
              rx={(i % 4) * 6}
            />
          ))
        ) : (
          Array.from({ length: 12 }, (_, i) => (
            <path
              key={i}
              transform={'translate(0 ' + i * 13 + ')'}
              d="M0 50Q60 -24 128 53T240 50v11Q180 126 128 65T0 61Z"
            />
          ))
        )}
      </g>
      <g fill={colour ? '#fd6438' : '#121212'}>
        <circle cx={index === 2 ? 65 : 138} cy={index === 1 ? 80 : 156} r="42" />
        <text x="16" y="294" fontSize="54" fontWeight="850" letterSpacing="-4">
          {samples[index]!.name.toUpperCase()}
        </text>
      </g>
    </svg>
  );
}
export default function DigitalXerox({ project }: ProjectViewProps) {
  const [id, select] = useState(0);
  const [colour, tint] = useState(true);
  const [copies, count] = useState(1);
  const [step, next] = useState(0);
  const [cancelled, cancel] = useState(false);
  const sample = samples[id]!;
  return (
    <>
      <Opening project={project}>
        <div className={s.fold} />
        <div className={s.poster}>
          <Artwork index={0} colour />
        </div>
      </Opening>
      <Story project={project}>
        <div className={s.press}>
          <div className={s.pile} style={{ '--sheets': Math.min(copies, 6) } as React.CSSProperties}>
            <Artwork index={id} colour={colour} />
          </div>
          <div className={s.order}>
            <fieldset disabled={step !== 0}>
              <legend>01 / Sample document</legend>
              <div className={ui.row}>
                {samples.map((item, i) => (
                  <button key={item.name} aria-pressed={id === i} onClick={() => select(i)}>
                    {item.name} · {item.pages} pp
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset disabled={step !== 0}>
              <legend>02 / Ink and copies</legend>
              <div className={ui.row}>
                <button aria-pressed={!colour} onClick={() => tint(false)}>
                  Black and white
                </button>
                <button aria-pressed={colour} onClick={() => tint(true)}>
                  Colour
                </button>
                <button aria-label="Remove a copy" disabled={copies === 1} onClick={() => count(copies - 1)}>
                  −
                </button>
                <span>{copies}</span>
                <button aria-label="Add a copy" disabled={copies >= 20} onClick={() => count(copies + 1)}>
                  +
                </button>
              </div>
            </fieldset>
            <div className={s.token} data-torn={step > 0} aria-live="polite">
              <p>
                {sample.pages} pages × {copies} {copies === 1 ? 'copy' : 'copies'} × ₹{rate(colour)}
              </p>
              <strong>₹{price(sample.pages, copies, colour)}</strong>
              <p>
                {step > 0 ? 'Sample token 024 / ' : ''}
                {cancelled ? 'Cancelled' : queue[step]}
              </p>
            </div>
            <div className={ui.row}>
              {step < 4 && (
                <button
                  data-primary
                  onClick={() => {
                    cancel(false);
                    next(move(step));
                  }}
                >
                  {actions[step]}
                </button>
              )}
              {step === 1 && (
                <button
                  onClick={() => {
                    cancel(true);
                    next(move(step, true));
                  }}
                >
                  Cancel order
                </button>
              )}
              <button
                onClick={() => {
                  next(0);
                  select(0);
                  count(1);
                  tint(true);
                  cancel(false);
                }}
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      </Story>
    </>
  );
}
