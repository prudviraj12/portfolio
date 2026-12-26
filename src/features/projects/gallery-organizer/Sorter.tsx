'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import type { Project } from '@/content/schema';
import { playCue } from '@/audio/player';
import { clamp } from '@/lib/math';
import { setProgress } from '@/stage/hooks';
import { StageMarker } from '@/stage/StageMarker';
import { ArchiveCheck } from './ArchiveCheck';
import { contents, EMPTY, placeOf, send, undo, waiting, type Library, type Place } from './library';
import { Photo } from './Photo';
import { SAMPLE_PHOTOS } from './photos';
import styles from './Sorter.module.css';

/** How far a picture has to be thrown, in pixels, counting the speed it leaves the hand with. */
const THROW = 130;

/** One picture at a time on a table between two places. */
export function Sorter({ demo }: { demo: Project['demo'] }) {
  const [library, setLibrary] = useState<Library>(EMPTY);
  const [said, say] = useState('');
  const table = useRef<HTMLDivElement>(null);
  const spots = useRef<Record<Place | 'middle', HTMLDivElement | null>>({
    memories: null,
    archive: null,
    middle: null,
  });
  const cards = useRef(new Map<string, HTMLDivElement>());
  const hold = useRef<{ x: number; y: number; at: number; speed: number; dx: number } | null>(null);

  const queue = waiting(library);
  const current = queue[0];
  const done = SAMPLE_PHOTOS.length - queue.length;

  /** Every picture is always on the table. Its place decides where it lies, and the change is the animation. */
  const settle = useCallback(() => {
    const surface = table.current?.getBoundingClientRect();
    const middle = spots.current.middle?.getBoundingClientRect();
    if (!surface || !middle) return;
    const deck = waiting(library);
    for (const photo of SAMPLE_PHOTOS) {
      const card = cards.current.get(photo.id);
      if (!card) continue;
      const ratio = photo.width / photo.height;
      const width = Math.min(middle.width, middle.height * ratio);
      const height = width / ratio;
      card.style.width = `${width}px`;
      card.style.height = `${height}px`;
      const place = placeOf(library, photo.id);
      let x = middle.left - surface.left + (middle.width - width) / 2;
      let y = middle.top - surface.top + (middle.height - height) / 2;
      let scale = 1;
      let turn = 0;
      let order: number;
      if (place) {
        const spot = spots.current[place]!.getBoundingClientRect();
        const pile = contents(library, place);
        const at = pile.findIndex((entry) => entry.id === photo.id);
        scale = Math.min(spot.width, spot.height) / Math.max(width, height);
        x = spot.left - surface.left + spot.width / 2 - width / 2 + ((at * 37) % 17) - 8;
        y = spot.top - surface.top + spot.height / 2 - height / 2 + ((at * 23) % 13) - 6;
        turn = (((at * 47) % 19) - 9) * 1.1;
        order = 20 + at;
      } else {
        const depth = deck.findIndex((entry) => entry.id === photo.id);
        /* The next pictures are visible underneath, slightly turned, like prints on a table. */
        turn = depth === 0 ? 0 : (((depth * 53) % 9) - 4) * 0.9;
        y += Math.min(depth, 3) * 5;
        scale = 1 - Math.min(depth, 3) * 0.018;
        order = 10 - depth;
        card.style.opacity = depth > 3 ? '0' : '1';
      }
      if (place) card.style.opacity = '1';
      card.style.zIndex = String(order);
      card.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${turn.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
    }
    if (table.current) table.current.dataset.ready = 'true';
  }, [library]);

  useLayoutEffect(settle, [settle]);
  useEffect(() => {
    if (!table.current) return;
    const observer = new ResizeObserver(settle);
    observer.observe(table.current);
    return () => observer.disconnect();
  }, [settle]);

  /* The light on either side of the room answers what lies in the trays. */
  useEffect(() => {
    setProgress('gallery-kept', contents(library, 'memories').length / 5);
    setProgress('gallery-archived', contents(library, 'archive').length / 5);
  }, [library]);
  useEffect(
    () => () => {
      setProgress('gallery-kept', 0);
      setProgress('gallery-archived', 0);
    },
    [],
  );

  const decide = (place: Place): void => {
    if (!current) return;
    const next = send(library, current.id, place);
    const left = waiting(next).length;
    setLibrary(next);
    playCue('page');
    say(
      `${current.name} ${place === 'archive' ? 'sent to the archive' : 'kept as a memory'}. ${
        left
          ? `Next: ${waiting(next)[0]!.name}, ${left} left.`
          : 'All ten are sorted. The archive can be checked.'
      }`,
    );
  };
  const back = (): void => {
    const next = undo(library);
    setLibrary(next);
    playCue('undo');
    say(`Undone. ${waiting(next)[0]?.name ?? 'The last picture'} is back.`);
  };
  const reset = (): void => {
    setLibrary(EMPTY);
    say('All ten pictures are back in the gallery.');
  };

  const onDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    hold.current = { x: event.clientX, y: event.clientY, at: event.timeStamp, speed: 0, dx: 0 };
  };
  const onMove = (event: PointerEvent<HTMLDivElement>): void => {
    const grip = hold.current;
    const surface = table.current;
    if (!grip || !surface) return;
    const dx = event.clientX - grip.x;
    const elapsed = Math.max(event.timeStamp - grip.at, 1);
    grip.speed = grip.speed * 0.7 + ((dx - grip.dx) / elapsed) * 0.3;
    grip.dx = dx;
    grip.at = event.timeStamp;
    const lift = clamp((event.clientY - grip.y) * 0.25, -40, 40);
    event.currentTarget.dataset.held = 'true';
    event.currentTarget.style.translate = `${dx}px ${lift}px`;
    event.currentTarget.style.rotate = `${clamp(dx * 0.03, -14, 14)}deg`;
    surface.dataset.lean = dx > 30 ? 'archive' : dx < -30 ? 'memories' : '';
  };
  const onUp = (event: PointerEvent<HTMLDivElement>): void => {
    const grip = hold.current;
    if (!grip) return;
    hold.current = null;
    const card = event.currentTarget;
    delete card.dataset.held;
    card.style.translate = '';
    card.style.rotate = '';
    if (table.current) table.current.dataset.lean = '';
    /* Where the picture would slide to if it were let go on a smooth table. */
    const reach = grip.dx + grip.speed * 190;
    if (event.type === 'pointerup' && Math.abs(reach) > THROW) decide(reach > 0 ? 'archive' : 'memories');
  };

  return (
    <section
      id="demo"
      className={styles.demo}
      aria-labelledby="demo-title"
      data-keys
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !current) return;
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        if (!event.repeat) decide(event.key === 'ArrowRight' ? 'archive' : 'memories');
      }}
    >
      <header className={styles.head}>
        <h2 id="demo-title">{demo.title}</h2>
        <div>
          <p>{demo.introduction}</p>
          <p className={styles.notice}>{demo.notice}</p>
        </div>
      </header>

      <div ref={table} className={styles.table} data-lean="" data-done={!current || undefined}>
        <StageMarker id="gallery-table" className={styles.surface} />
        <div className={styles.side} data-place="memories">
          <div
            ref={(node) => {
              spots.current.memories = node;
            }}
            className={styles.spot}
          />
          <p>
            Memories <b>{contents(library, 'memories').length}</b>
          </p>
        </div>
        <div className={styles.side} data-place="archive">
          <div
            ref={(node) => {
              spots.current.archive = node;
            }}
            className={styles.spot}
          />
          <p>
            Study archive <b>{contents(library, 'archive').length}</b>
          </p>
        </div>
        <div
          ref={(node) => {
            spots.current.middle = node;
          }}
          className={styles.middle}
        />

        {SAMPLE_PHOTOS.map((photo) => {
          const active = photo === current;
          return (
            <div
              key={photo.id}
              ref={(node) => {
                if (node) cards.current.set(photo.id, node);
                else cards.current.delete(photo.id);
              }}
              className={styles.card}
              aria-hidden={!active}
              data-active={active || undefined}
              onPointerDown={active ? onDown : undefined}
              onPointerMove={active ? onMove : undefined}
              onPointerUp={active ? onUp : undefined}
              onPointerCancel={active ? onUp : undefined}
            >
              <Photo photo={photo} large silent={!active} />
            </div>
          );
        })}

        {!current ? <ArchiveCheck library={library} onChange={setLibrary} say={say} /> : null}
      </div>

      <div className={styles.controls}>
        {current ? (
          <>
            <p className={styles.count}>
              <strong>{current.name}</strong> {done + 1} of {SAMPLE_PHOTOS.length}
            </p>
            <button type="button" className={styles.keep} onClick={() => decide('memories')}>
              Keep as a memory
            </button>
            <button type="button" className={styles.send} onClick={() => decide('archive')}>
              Send to the archive
            </button>
          </>
        ) : null}
        <p className={styles.back}>
          <button type="button" disabled={!library.past.length} onClick={back}>
            Undo
          </button>
          <button type="button" disabled={!library.past.length} onClick={reset}>
            Start again
          </button>
        </p>
      </div>
      <p className="visually-hidden" role="status">
        {said}
      </p>
    </section>
  );
}
