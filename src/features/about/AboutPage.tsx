'use client';

import { useRef, useState, type PointerEvent } from 'react';
import type { Availability, Profile } from '@/content/schema';
import { smoothstep, clamp } from '@/lib/math';
import { StageAnchor } from '@/stage/StageAnchor';
import { stageLoop, useScrollProgress } from '@/stage/hooks';
import { useStage } from '@/stage/store';
import { Chapters } from './Chapters';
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
                {profile.degreeShort}. {profile.roles[0]}
              </div>
            </div>
          </div>
          <div className={s.back} aria-hidden={!back}>
            <dl>
              <dt>Languages</dt>
              <dd>{profile.languages.join(', ')}</dd>
              <dt>Interests</dt>
              <dd>{profile.interests.join(', ')}</dd>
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
        Flip
      </button>
      <noscript>
        <p>
          {profile.languages.join(', ')}. {profile.interests.join(', ')}. {availability.label}:{' '}
          {availability.openTo.join(', ')}.
        </p>
      </noscript>
    </header>
  );
}

export function AboutPage({ profile, availability }: Props) {
  const folded = useRef<HTMLHeadingElement>(null);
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
      <Chapters story={profile.story} />
      <blockquote data-part="motto">“{profile.motto}”</blockquote>
    </div>
  );
}
