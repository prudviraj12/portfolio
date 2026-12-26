'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { PortfolioEvent, SiteCopy } from '@/content/schema';
import { formatDateRange } from '@/lib/dates';
import { useScrollProgress } from '@/stage/hooks';
import { useStage } from '@/stage/store';
import { StageAnchor } from '@/stage/StageAnchor';
import { StageMarker } from '@/stage/StageMarker';
import { StageLink } from '@/stage/navigation';
import styles from './AchievementsPage.module.css';

export interface AchievementsPageProps {
  events: PortfolioEvent[];
  copy: SiteCopy['achievements'];
  projectNames: Record<string, string>;
}

type CertificateData = PortfolioEvent['certificates'][number];
function Certificate({ certificate }: { certificate: CertificateData }) {
  const [media, setMedia] = useState<'image' | 'pdf' | 'error' | 'pending'>('pending');
  const [zoom, setZoom] = useState(1);
  const dialog = useRef<HTMLDialogElement>(null);
  const source = '/api/assets/' + certificate.assetId;
  useEffect(() => {
    const controller = new AbortController();
    fetch(source, { method: 'HEAD', signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw Error();
        const type = response.headers.get('content-type') ?? '';
        setMedia(type.startsWith('image/') ? 'image' : type.startsWith('application/pdf') ? 'pdf' : 'error');
      })
      .catch(() => {
        if (!controller.signal.aborted) setMedia('error');
      });
    return () => controller.abort();
  }, [source]);
  if (media === 'error') return <p role="status">Certificate preview unavailable.</p>;
  const image = media === 'image';
  return (
    <>
      <button
        className={styles.certificate}
        onClick={() => {
          setZoom(1);
          dialog.current?.showModal();
        }}
      >
        {image ? (
          /* eslint-disable-next-line @next/next/no-img-element -- access-checked original asset must bypass the shared image cache */
          <img src={source} alt={certificate.alt} loading="lazy" onError={() => setMedia('error')} />
        ) : null}
        View certificate {media === 'pdf' ? '(PDF)' : ''}
      </button>
      <dialog ref={dialog} aria-label={certificate.alt} className={styles.dialog} data-keys>
        <div className={styles.actions}>
          <button onClick={() => dialog.current?.close()}>Close</button>
          {image ? (
            <>
              <button disabled={zoom === 1} onClick={() => setZoom(zoom - 0.5)} aria-label="Zoom out">
                −
              </button>
              <output>{zoom * 100}%</output>
              <button aria-label="Zoom in" disabled={zoom === 4} onClick={() => setZoom(zoom + 0.5)}>
                +
              </button>
            </>
          ) : null}
          <a href={source} target="_blank" rel="noopener">
            Open the {media === 'pdf' ? 'PDF' : 'original'}
          </a>
        </div>
        {image ? (
          <div tabIndex={0} className={styles.view}>
            {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
            <img
              alt={certificate.alt}
              src={source}
              loading="lazy"
              style={{ width: zoom * 100 + '%', height: zoom * 100 + '%' }}
            />
          </div>
        ) : (
          <p>
            {certificate.alt}
            {media === 'pdf' ? '. Open the PDF in a new tab for full-screen viewing and zoom.' : ''}
          </p>
        )}
      </dialog>
    </>
  );
}

function Exhibit({
  event,
  projectNames,
}: {
  event: PortfolioEvent;
  projectNames: AchievementsPageProps['projectNames'];
}) {
  return (
    <li
      id={'exhibit-' + event.slug}
      tabIndex={-1}
      data-event-node={event.slug}
      style={{ '--first': event.colours[0], '--second': event.colours[1] } as CSSProperties}
    >
      <article>
        <div className={styles.frame} data-lamp>
          <p>{event.startDate ? formatDateRange(event.startDate, event.endDate) : 'Date to be added'}</p>
          <h2>{event.title}</h2>
          <p>{event.subtitle}</p>
        </div>
        <p>{event.summary}</p>
        <p className="label">{[event.venue, ...event.organisers].filter(Boolean).join(', ')}</p>
        {event.project && projectNames[event.project] ? (
          <StageLink href={'/projects/' + event.project}>{projectNames[event.project]}</StageLink>
        ) : null}
        {event.certificates.map((certificate) => (
          <Certificate key={certificate.assetId} certificate={certificate} />
        ))}
      </article>
    </li>
  );
}

export function AchievementsPage({ events, copy, projectNames }: AchievementsPageProps) {
  const track = useRef<HTMLDivElement>(null);
  const reduced = useStage((state) => state.motion === 'reduced');
  const dated = events
    .filter((event) => event.startDate)
    .sort((a, b) => a.startDate!.localeCompare(b.startDate!));
  const undated = events.filter((event) => !event.startDate);
  useScrollProgress('achievements-opening', track, { start: 'top top', end: 'bottom bottom' });
  return (
    <>
      <header className={styles.opening}>
        {/* The trophy waits a little longer than the words, until its gold has reached the line. */}
        <div ref={track} className={styles.track}>
          <div className={styles.pin}>
            <StageAnchor id="achievements" theme="achievements" className={styles.trophy} />
          </div>
        </div>
        <div className={styles.words}>
          <h1>{copy.title}</h1>
          <p>{copy.introduction}</p>
        </div>
      </header>
      <div className={styles.timeline}>
        <nav aria-label="Jump to event" className={styles.index}>
          {[...dated, ...undated].map((event) => (
            <a
              key={event.slug}
              href={'#exhibit-' + event.slug}
              onClick={(e) => {
                e.preventDefault();
                const item = document.getElementById('exhibit-' + event.slug);
                item?.focus({ preventScroll: true });
                item?.scrollIntoView({ block: 'center', behavior: reduced ? 'instant' : 'smooth' });
              }}
            >
              {event.title}
            </a>
          ))}
        </nav>
        {dated.length > 0 ? (
          <div className={styles.dated}>
            <StageMarker id="achievements-line" className={styles.line} />
            <ol role="list">
              {dated.map((event) => (
                <Exhibit key={event.slug} event={event} projectNames={projectNames} />
              ))}
            </ol>
          </div>
        ) : null}
        <div className={styles.last}>
          {undated.length > 0 ? (
            <ul className={styles.undated} role="list">
              {undated.map((event) => (
                <Exhibit key={event.slug} event={event} projectNames={projectNames} />
              ))}
            </ul>
          ) : null}
          {/* The next frame on the wall is still empty. */}
          <p className={styles.closing} data-lamp>
            {copy.closing}
          </p>
        </div>
      </div>
    </>
  );
}
