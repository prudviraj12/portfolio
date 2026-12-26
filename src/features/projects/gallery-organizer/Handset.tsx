import type { Project } from '@/content/schema';
import { StageMarker } from '@/stage/StageMarker';
import { Photo } from './Photo';
import { SAMPLE_PHOTOS } from './photos';
import { Still } from './Still';
import styles from './Handset.module.css';

const picture = (id: string) => SAMPLE_PHOTOS.find((photo) => photo.id === id)!;
const DOCUMENTS = ['notes', 'textbook', 'question-paper'].map(picture);

function Tick() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="12" />
      <path d="m6.500 12.500 3.700 3.700 7.300-8" />
    </svg>
  );
}

/** What each step looks like, in the order of the project's own list. Steps added later simply have no picture. */
const PICTURES = [
  <div key="gallery" className={styles.gallery}>
    {SAMPLE_PHOTOS.slice(0, 9).map((photo) => (
      <Photo key={photo.id} photo={photo} silent />
    ))}
  </div>,
  <div key="sort" className={styles.sorting}>
    {['textbook', 'kites', 'notes', 'lake'].map((id) => (
      <Photo key={id} photo={picture(id)} silent />
    ))}
  </div>,
  <div key="archive" className={styles.stack}>
    {DOCUMENTS.map((photo) => (
      <Photo key={photo.id} photo={photo} silent />
    ))}
  </div>,
  <div key="verify" className={styles.verified}>
    {DOCUMENTS.map((photo) => (
      <span key={photo.id}>
        <Photo photo={photo} silent />
        <Tick />
      </span>
    ))}
  </div>,
  <div key="recover" className={styles.recovered}>
    <Photo photo={picture('kites')} silent />
  </div>,
];

/** A phone lying on its side holds every step. The way back is part of the same drawing as the way there. */
export function Handset({ build }: { build: Project['build'] }) {
  return (
    <section className={styles.build} aria-labelledby="build">
      <div className={styles.head}>
        <div>
          <h2 id="build">{build.title}</h2>
          <p className={styles.network} aria-hidden="true">
            <svg viewBox="0 0 48 36" focusable="false">
              <path d="M4 13a29 29 0 0 1 40 0M11.500 20.500a18 18 0 0 1 25 0M18.500 27.500a8 8 0 0 1 11 0" />
              <path d="M8 3 40 34" />
            </svg>
            No network needed
          </p>
        </div>
        {/* The notes arrive here in stacks and are taken in by the phone below. */}
        <div className={styles.stacks} aria-hidden="true">
          <StageMarker id="gallery-stacks" className={styles.fill} />
        </div>
      </div>
      <div className={styles.handset}>
        <i className={styles.camera} aria-hidden="true" />
        <ol role="list" className={styles.steps}>
          {build.flow.map((step, i) => (
            <li key={step.name} data-step={i + 1}>
              <div className={styles.picture} aria-hidden="true">
                {PICTURES[i]}
              </div>
              <h3>{step.name}</h3>
              <p>{step.detail}</p>
            </li>
          ))}
        </ol>
        <svg
          className={styles.way}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M91 78V88Q91 94 88 94H12Q9 94 9 88V80" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <div className={styles.explained}>
        <div>
          {build.body.map((text) => (
            <p key={text}>{text}</p>
          ))}
          {build.stack.length ? (
            <dl>
              {build.stack.map((item) => (
                <div key={item.name}>
                  <dt>{item.name}</dt>
                  <dd>{item.purpose}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
        {/* Every note between two sheets of glass. They close while the visitor reads. */}
        <div className={styles.archive} aria-hidden="true">
          <StageMarker id="gallery-archive" className={styles.fill} />
          <Still ids={['notes', 'question-paper', 'textbook']} />
        </div>
      </div>
    </section>
  );
}
