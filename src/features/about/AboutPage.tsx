'use client';

import { useRef, useState, type PointerEvent } from 'react';
import type { Availability, Profile } from '@/content/schema';
import { smoothstep, clamp } from '@/lib/math';
import { StageAnchor } from '@/stage/StageAnchor';
import { StageMarker } from '@/stage/StageMarker';
import { stageLoop, useScrollProgress } from '@/stage/hooks';
import { useStage } from '@/stage/store';
import s from './About.module.css';

type Props = { profile: Profile; availability: Availability };

function Identity({ profile, availability }: Props) {
  const [back, setBack] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const reduced = useStage((state) => state.motion === 'reduced');
  const preview = useStage((state) => state.preview);
  function tilt(e: PointerEvent<HTMLDivElement>) {
    if (
      !card.current ||
      reduced ||
      (!e.currentTarget.hasPointerCapture(e.pointerId) && e.pointerType !== 'mouse')
    )
      return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = clamp((e.clientX - rect.left) / rect.width) - 0.5,
      y = clamp((e.clientY - rect.top) / rect.height) - 0.5;
    card.current.style.setProperty('--x', x * 24 + 'deg');
    card.current.style.setProperty('--y', -y * 21 + 'deg');
    card.current.style.setProperty('--shine', 50 + x * 95 + '%');
    stageLoop.poke();
  }
  function release() {
    card.current?.removeAttribute('style');
    stageLoop.poke(640);
  }
  return (
    <header className={s.hero}>
      <div
        className={s.space}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          tilt(e);
        }}
        onPointerMove={tilt}
        onLostPointerCapture={release}
        onPointerLeave={release}
      >
        <div ref={card} className={s.card} data-back={back && !preview}>
          <div className={s.front} aria-hidden={back}>
            <StageAnchor
              className={s.monogram}
              id="about"
              theme="about"
              ground={0}
              hidden={() => back && !preview}
            />
            <p className={s.origin}>
              {profile.city}
              <br />
              {profile.country}
            </p>
            <div className={s.strip}>
              <h1>{profile.fullName}</h1>
              <div>
                {profile.degreeShort} <span aria-hidden> / </span>
                {profile.roles[0]}
              </div>
            </div>
          </div>
          <div className={s.back} aria-hidden={!back}>
            <dl>
              <dt>Languages</dt>
              <dd>{profile.languages.join(' · ')}</dd>
              <dt>Interests</dt>
              <dd>{profile.interests.join(' · ')}</dd>
              <dt>{availability.label}</dt>
              <dd>
                {availability.openTo.join(', ')} {availability.note}
              </dd>
            </dl>
          </div>
        </div>
      </div>
      <button
        className={'glass ' + s.flip}
        onClick={() => {
          setBack(!back);
          stageLoop.poke(810);
        }}
        aria-pressed={back}
      >
        Flip <span aria-hidden>↻</span>
      </button>
      <p className="label">Scroll for my story</p>
      <noscript>
        <p>
          {profile.languages.join(', ')} · {profile.interests.join(', ')} · {availability.label} ·{' '}
          {availability.openTo.join(', ')}
        </p>
      </noscript>
    </header>
  );
}

function Football() {
  const field = useRef<HTMLDivElement>(null);
  const reduced = useStage((state) => state.motion === 'reduced');
  const [hits, setHits] = useState(0);
  function kick() {
    if (!field.current) return;
    setHits((h) => h + 1);
    if (reduced) return;
    const ball = field.current.querySelector<HTMLElement>('[data-stage-marker]');
    if (!ball) return;
    for (const animation of field.current.getAnimations({ subtree: true })) animation.cancel();
    const travel = field.current.clientWidth - ball.clientWidth;
    const peak = field.current.clientHeight * 0.57;
    const frames = Array.from({ length: 61 }, (_, index) => {
      const t = index / 60;
      const x = t < 0.4 ? t / 0.4 : 1 - (t - 0.4) / 0.6;
      const bounce = t < 0.4 ? t / 0.4 : t < 0.84 ? (t - 0.4) / 0.44 : (t - 0.84) / 0.16;
      const y = -4 * bounce * (1 - bounce) * peak * (t < 0.4 ? 1 : t < 0.84 ? 0.5 : 0.08);
      return { transform: 'translate(' + x * travel + 'px,' + y + 'px)' };
    });
    ball.animate(frames, { duration: 1500 });
    field.current.querySelectorAll('code').forEach((symbol, i) => {
      symbol.animate(
        [
          { transform: 'none' },
          { transform: 'translate(50%, -70%) rotate(90deg)' },
          { transform: 'translate(30%, 25%) rotate(110deg)' },
          { transform: 'none' },
        ],
        { duration: 900, delay: 540 + i * 45, easing: 'ease-out' },
      );
    });
    stageLoop.poke(1600);
  }
  return (
    <div className={s.pitch}>
      <div ref={field} className={s.field} aria-hidden>
        <StageMarker id="football" className={s.ball} />
        <code>{'{'}</code>
        <code>/</code>
        <code>{'}'}</code>
      </div>
      <button className={'glass ' + s.flip} onClick={kick}>
        Kick the ball
      </button>
      {hits > 0 ? (
        <button className={s.play} onClick={() => window.dispatchEvent(new Event('pr:football'))}>
          Play target game ↗
        </button>
      ) : null}
      <output className="label">{hits > 0 ? 'Hits · ' + hits : ''}</output>
    </div>
  );
}

function StoryArt({ id }: { id: string }) {
  if (id === 'football') return <Football />;
  if (id === 'notes')
    return (
      <div aria-hidden className={s.photos}>
        <i />
        <i />
        <i />
      </div>
    );
  return (
    <svg aria-hidden className={s.net} viewBox="0 0 300 220" fill="none">
      {Array.from({ length: 4 }, (_, i) =>
        Array.from({ length: 3 }, (_, j) => (
          <path
            key={i + '-' + j}
            d={'M40 ' + (35 + 50 * i) + ' L150 ' + (20 + 90 * j) + ' L260 ' + (35 + 50 * i)}
          />
        )),
      )}
      {[40, 150, 260].map((x, k) =>
        Array.from({ length: k === 1 ? 3 : 4 }, (_, i) => (
          <circle key={x + '-' + i} cx={x} cy={k === 1 ? 20 + 90 * i : 35 + 50 * i} r={k === 1 ? 8 : 5} />
        )),
      )}
    </svg>
  );
}

export function AboutPage({ profile, availability }: Props) {
  const folded = useRef<HTMLHeadingElement>(null);
  const story = useRef<HTMLDivElement>(null);
  useScrollProgress('unfold', folded, {
    start: 'top 100%',
    end: 'bottom 70%',
    onChange: (value) => {
      const bands = folded.current?.children;
      if (!bands) return;
      Array.from(bands).forEach((band, index) => {
        const t = smoothstep(index / (bands.length + 1), (index + 2) / (bands.length + 1), value);
        (band as HTMLElement).style.setProperty('--fold', String(1 - t));
      });
    },
  });
  useScrollProgress('story', story, {
    onChange: (t) => story.current?.style.setProperty('--read', String(t)),
  });
  return (
    <div className={s.about}>
      <Identity profile={profile} availability={availability} />
      <h2 ref={folded} className={s.bands}>
        {profile.statement.map((line, i) => (
          <span key={i} data-stage-cover="light">
            {line}
          </span>
        ))}
      </h2>
      <p className={s.intro}>{profile.introduction}</p>
      <div ref={story}>
        {profile.story.map((part, i) => (
          <section className={s.chapter} key={part.id}>
            <div>
              <span className="label">
                0{i + 1} / 0{profile.story.length}
              </span>
              <h3>{part.title}</h3>
              <p>{part.body}</p>
            </div>
            <StoryArt id={part.id} />
          </section>
        ))}
      </div>
      <blockquote>“{profile.motto}”</blockquote>
    </div>
  );
}
