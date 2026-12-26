'use client';
import Image from 'next/image';
import { useRef, useState, type CSSProperties } from 'react';
import type { ProjectViewProps } from '../registry';
import { Opening, Story } from '../shared/Story';
import ui from '../shared/Story.module.css';
import { photoSource, SAMPLE_PHOTOS as photos, type SamplePhoto } from './photos';
import s from './Gallery.module.css';

function Print({ photo, large = false }: { photo: SamplePhoto; large?: boolean }) {
  return (
    <Image
      unoptimized
      src={photoSource(photo.id, !large)}
      width={photo.width}
      height={photo.height}
      alt={photo.alt}
      draggable={false}
    />
  );
}
function Compare() {
  const [mix, change] = useState(0);
  return (
    <div className={s.compare}>
      <h2>One roll, two collections</h2>
      <div className={s.grid} aria-hidden>
        {photos.map((photo, i) => {
          const sorted =
            (photo.kind === 'memory' ? 0 : 5) +
            photos.slice(0, i).filter((item) => item.kind === photo.kind).length;
          return (
            <div
              key={photo.id}
              style={{
                transform:
                  'translate(' +
                  ((sorted % 5) - (i % 5)) * mix +
                  '%, ' +
                  (Math.floor(sorted / 5) - Math.floor(i / 5)) * mix +
                  '%)',
              }}
            >
              <Print photo={photo} />
            </div>
          );
        })}
      </div>
      <label>
        Mixed gallery <span>Memories above, study below</span>
        <input
          aria-label="Compare before and after"
          type="range"
          value={mix}
          onChange={(event) => change(+event.target.value)}
        />
      </label>
      <div className={ui.row}>
        <button onClick={() => change(0)}>Before</button>
        <button onClick={() => change(100)}>After</button>
      </div>
    </div>
  );
}
function Sort() {
  const [history, setHistory] = useState<boolean[][]>([[]]);
  const decisions = history[history.length - 1]!;
  const next = photos[decisions.length];
  const archived = photos.filter((_, i) => decisions[i]);
  const [checked, verify] = useState<string[]>([]);
  const drag = useRef(0);
  const commit = (items: boolean[]) => {
    setHistory([...history, items]);
    verify([]);
  };
  const choose = (archive: boolean) => {
    if (next) commit([...decisions, archive]);
  };
  return (
    <div
      className={s.sort}
      data-keys
      onKeyDown={(e) => {
        if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.repeat) return;
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          choose(e.key === 'ArrowRight');
        }
      }}
    >
      <div className={s.stack}>
        {next ? (
          <div
            className={s.print}
            key={next.id}
            onPointerDown={(e) => {
              drag.current = e.clientX;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId))
                e.currentTarget.style.translate =
                  Math.max(-85, Math.min(85, e.clientX - drag.current)) + 'px 0';
            }}
            onLostPointerCapture={(e) => {
              e.currentTarget.style.translate = '';
            }}
            onPointerUp={(e) => {
              const dx = e.clientX - drag.current;
              if (Math.abs(dx) > 42) choose(dx > 0);
            }}
          >
            <Print photo={next} large />
          </div>
        ) : (
          <p>Review your archive</p>
        )}
      </div>
      <div className={s.actions}>
        <p role="status">{next ? decisions.length + 1 + ' / 10 · ' + next.name : 'All ten sorted'}</p>
        <p>
          {next
            ? 'Swipe or use the arrow keys while focused here. Left keeps a picture. Right archives it.'
            : 'Check the files individually or restore a picture to memories.'}
        </p>
        <div className={ui.row}>
          <button disabled={!next} onClick={() => choose(false)}>
            ← Keep
          </button>
          <button data-primary disabled={!next} onClick={() => choose(true)}>
            Archive →
          </button>
          <button
            disabled={history.length < 2}
            onClick={() => {
              setHistory(history.slice(0, -1));
              verify([]);
            }}
          >
            Undo
          </button>
          <button
            onClick={() => {
              setHistory([[]]);
              verify([]);
            }}
          >
            Reset
          </button>
        </div>
        <h3>Archive · {archived.length}</h3>
        {archived.map((photo) => (
          <div key={photo.id} className={ui.row}>
            <Print photo={photo} />
            <span>{photo.name}</span>
            <button
              aria-label={'Restore ' + photo.name}
              onClick={() => commit(decisions.map((keep, i) => (photos[i] === photo ? false : keep)))}
            >
              Restore
            </button>
            <button
              aria-label={(checked.includes(photo.id) ? 'Checked ' : 'Check ') + photo.name}
              disabled={checked.includes(photo.id)}
              onClick={() => verify([...checked, photo.id])}
            >
              {checked.includes(photo.id) ? 'Checked' : 'Check'}
            </button>
          </div>
        ))}
        {archived.length > 0 && archived.length === checked.length && (
          <p role="status">All archived pictures checked.</p>
        )}
      </div>
    </div>
  );
}
export default function GalleryOrganizer({ project }: ProjectViewProps) {
  return (
    <>
      <Opening project={project}>
        <div className={s.screen} />
        <div className={s.collection}>
          <p>01 / Memories</p>
          <p>02 / Study archive</p>
        </div>
        {photos.map((photo, i) => (
          <div
            key={photo.id}
            className={s.fly}
            style={
              {
                '--x': (i % 2 ? 1 : -1) * (43 + (i % 3) * 9) + '%',
                '--y': -41 + Math.floor(i / 2) * 20 + '%',
                '--u': (i % 2 ? 7 : -7) + '%',
                '--v': -27 + Math.floor(i / 2) * 13.5 + '%',
                '--col': (Math.floor(i / 2) - 2) * 17 + '%',
                '--row': (i % 2 === 0 ? -1 : 1) * 16 + '%',
                '--angle': (i % 2 ? 1 : -1) * (9 + i * 2) + 'deg',
              } as CSSProperties
            }
          >
            <Print photo={photo} />
          </div>
        ))}
      </Opening>
      <Story project={project} after={<Compare />}>
        <Sort />
      </Story>
      <div className={s.close} aria-hidden>
        <div>
          {photos.map((photo) => (
            <Print key={photo.id} photo={photo} />
          ))}
        </div>
      </div>
    </>
  );
}
