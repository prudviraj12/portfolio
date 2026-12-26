'use client';
import { useState, type PointerEvent } from 'react';
import type { ProjectViewProps } from '../registry';
import { Opening, Story } from '../shared/Story';
import ui from '../shared/Story.module.css';
import s from './Mine.module.css';
import { zones, roles, severity, report } from './risk';
const initial = [20, 43, 69];
function illuminate(e: PointerEvent<HTMLDivElement>) {
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--lamp', e.clientX - rect.left + 'px ' + (e.clientY - rect.top) + 'px');
}
function Cutaway({ id = 'rock' }: { id?: string }) {
  return (
    <svg viewBox="0 0 840 540" preserveAspectRatio="none" aria-hidden>
      <defs>
        <pattern id={id} width="134" height="79" patternUnits="userSpaceOnUse" patternTransform="rotate(-15)">
          <path fill="#564637" d="M0 0h134v79H0z" />
          <path fill="#40352a" d="M0 0h85l49 43v36H33L0 50z" />
          <path
            fill="none"
            stroke="#2f281e"
            strokeWidth="2"
            d="M0 18H58L92 2H134M0 56h44l14-38m5 61L44 56l41-17h49"
          />
        </pattern>
      </defs>
      <path fill={'url(#' + id + ')'} d="M0 36L120 14 227 32 341 25 537 48 752 12 840 13V540H0Z" />
      <path fill="#191717" d="M0 320L840 167V220L0 395zM0 490L840 360V540H0Z" />
      <path stroke="#13100e" strokeWidth="65" d="M174 0V460M174 131H674M174 281H790M174 426H680" />
      <path stroke="#a38d69" strokeWidth="4" d="M148 0V466M200 0V466M174 156H674M174 306H790M174 451H680" />
      {Array.from({ length: 19 }, (_, i) => (
        <path key={i} d={'M148 ' + i * 24 + 'h52'} stroke="#8a7151" strokeWidth="3" />
      ))}
      {[99, 249, 394].map((y) => (
        <g key={y} transform={'translate(207 ' + y + ')'}>
          {Array.from({ length: 6 }, (_, i) => (
            <g key={i} transform={'translate(' + i * 77 + ' 0)'}>
              <path stroke="#8b6748" strokeWidth="7" d="M5 57V5H75V57M5 31L29 5M75 31L52 5" fill="none" />
              <path stroke="#c7ad7e" strokeWidth="2" d="M0 5h77M0 52h77M9 52l5 5M44 52l5 5" />
            </g>
          ))}
        </g>
      ))}
    </svg>
  );
}
export default function CoalTrackAi({ project }: ProjectViewProps) {
  const [index, choose] = useState(0);
  const [values, change] = useState(initial);
  const [role, view] = useState(0);
  const value = values[index]!;
  return (
    <>
      <Opening
        project={project}
        exit={
          <div className={s.shaft} aria-hidden onPointerMove={illuminate}>
            <Cutaway id="opening-rock" />
            <div className={s.shade} />
            <span>Simulation · Mine cross-section</span>
          </div>
        }
      />
      <Story
        project={project}
        diagram={
          <div className={s.access}>
            <p>Example access · {roles[role]}</p>
            {roles.map((r, i) => (
              <button key={r} aria-pressed={i === role} onClick={() => view(i)}>
                {r}
              </button>
            ))}
            <p>
              {zones[index]} / {role === 0 || role === 4 ? '████' : value} / {report(role, index, value)}
            </p>
          </div>
        }
      >
        <div className={s.mine}>
          <div
            className={s.tunnels}
            onPointerMove={illuminate}
            onPointerDown={illuminate}
            onPointerLeave={(e) => e.currentTarget.style.removeProperty('--lamp')}
            style={{ '--target': 42 + index * 14 + '% ' + (24 + index * 27.5) + '%' } as React.CSSProperties}
          >
            <Cutaway />
            <div className={s.shade} />
            <p>Simulation</p>
            {zones.map((zone, i) => (
              <div className={s.level} key={zone} style={{ top: 24 + i * 27.5 + '%' }}>
                <small>−{(i + 1) * 50} m</small>
                <button
                  onClick={() => choose(i)}
                  aria-pressed={index === i}
                  style={{ left: 42 + i * 14 + '%' }}
                >
                  {zone} {values[i]! > 60 ? '⚠' : ''}
                </button>
              </div>
            ))}
          </div>
          <div className={s.panel}>
            <h3>{zones[index]}</h3>
            <label>
              Fictional risk score · {value}
              <input
                type="range"
                value={value}
                onChange={(e) => change(values.map((v, i) => (i === index ? +e.target.value : v)))}
              />
            </label>
            <div className={ui.row}>
              {[20, 45, 70, 90].map((n) => (
                <button key={n} onClick={() => change(values.map((v, i) => (i === index ? n : v)))}>
                  {severity(n)}
                </button>
              ))}
            </div>
            <label>
              View as{' '}
              <select value={role} onChange={(e) => view(+e.target.value)}>
                {roles.map((r, i) => (
                  <option key={r} value={i}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
            <div role="status">
              <strong
                style={{
                  color: value > 80 ? '#ff8e85' : value > 60 ? '#ffb237' : value > 30 ? '#ffdf9d' : '#9de4cb',
                }}
              >
                {severity(value)} · {value > 60 ? 'Limit exceeded' : 'Within limit'}
              </strong>
              <p>{report(role, index, value)}</p>
            </div>
            <button
              onClick={() => {
                change(initial);
                choose(0);
                view(0);
              }}
            >
              Reset
            </button>
          </div>
        </div>
      </Story>
    </>
  );
}
