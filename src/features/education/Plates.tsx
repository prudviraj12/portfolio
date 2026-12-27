import type { Education } from '@/content/schema';
import { StageLink } from '@/stage/navigation';
import s from './Book.module.css';

type Chapter = Education['chapters'][number];
interface PlateProps {
  chapter: Chapter;
  education: Education;
  projectNames: Record<string, string>;
  onOpen: (chapter: number) => void;
  current: number;
}

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth'];
const ordinal = (text: string): number => ORDINALS.findIndex((word) => text.toLowerCase().startsWith(word));

/** Opposite the first chapter: whose book this is, and what is in it. */
function Contents({ education, onOpen, current }: PlateProps) {
  return (
    <div className={s.contents}>
      <p>{education.institution}</p>
      <p>
        {education.degree}, {education.branch}
      </p>
      <ol role="list">
        {education.chapters.map((chapter, i) => (
          <li key={chapter.id} data-rule>
            <button type="button" onClick={() => onOpen(i)} aria-current={current === i ? 'page' : undefined}>
              <span>{chapter.title}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The years of the degree as a flight of steps, two for each year, climbed as far as the content says. */
function Years({ education }: PlateProps) {
  const years = Math.max(1, Math.min(6, education.endYear - education.startYear));
  const [year, half] = [ordinal(education.year), ordinal(education.semester)];
  const reached = year < 0 || half < 0 ? 0 : year * 2 + half + 1;
  const count = years * 2;
  const step = 200 / count;
  const top = (i: number): number => 214 - (i + 1) * (150 / count);
  return (
    <figure className={s.figure}>
      <svg viewBox="0 0 220 240" data-print aria-hidden="true" focusable="false">
        {Array.from({ length: count }, (_, i) => {
          const [x, y] = [10 + i * step, top(i)];
          const lines = Array.from({ length: 5 }, (_line, k) => `M${x + (k + 1) * (step / 6)} ${y}V214`).join(
            '',
          );
          return (
            <g key={i}>
              {i < reached ? (
                <path className={i === reached - 1 ? s.now : s.tint} d={`M${x} ${y}h${step}V214h-${step}z`} />
              ) : (
                <path className={s.thin} d={lines} />
              )}
              <path className={s.line} d={`M${x} ${y}h${step}V214h-${step}z`} />
            </g>
          );
        })}
        <path className={s.line} d="M2 214h216M10 214v10M210 214v10" />
      </svg>
      <figcaption>
        <span>{education.startYear}</span>
        {reached ? (
          <span>
            {education.year}, {education.semester.toLowerCase()}
          </span>
        ) : null}
        <span>{education.endYear}</span>
      </figcaption>
    </figure>
  );
}

/** What was built alongside. */
function Built({ projectNames }: PlateProps) {
  return (
    <ul role="list" className={s.built}>
      {Object.entries(projectNames).map(([slug, name]) => (
        <li key={slug} data-rule>
          <StageLink href={`/projects/${slug}`}>
            <span>{name}</span>
          </StageLink>
        </li>
      ))}
    </ul>
  );
}

/** Three figures, one for each subject: linked tables, a graph with its shortest way, and a chip on its bus. */
function Subjects() {
  const nodes = [
    [26, 130],
    [66, 98],
    [74, 156],
    [122, 112],
    [130, 160],
    [178, 100],
    [192, 146],
  ] as const;
  const edges = [
    [0, 1],
    [0, 2],
    [1, 2],
    [1, 3],
    [2, 4],
    [3, 4],
    [3, 5],
    [4, 6],
    [5, 6],
  ] as const;
  const way = [
    [0, 1],
    [1, 3],
    [3, 5],
  ] as const;
  const path = (list: readonly (readonly [number, number])[]): string =>
    list.map(([a, b]) => `M${nodes[a]![0]} ${nodes[a]![1]}L${nodes[b]![0]} ${nodes[b]![1]}`).join('');
  return (
    <figure className={s.figure}>
      <svg viewBox="0 0 220 270" data-print aria-hidden="true" focusable="false">
        <path className={s.tint} d="M12 8h78v15H12zM132 28h76v15h-76z" />
        <path
          className={s.thin}
          d="M12 23h78M12 36h78M12 49h78M40 8v54M132 43h76M132 56h76M132 69h76M160 28v54"
        />
        <path className={s.line} d="M12 8h78v54H12zM132 28h76v54h-76zM90 42.5h20v20h22" />
        <path className={s.thin} d={path(edges)} />
        <path className={s.strong} d={path(way)} />
        {nodes.map(([x, y], i) => (
          <path
            key={i}
            className={[0, 1, 3, 5].includes(i) ? s.dot : s.hollow}
            d={`M${x - 5} ${y}a5 5 0 1 0 10 0a5 5 0 1 0 -10 0z`}
          />
        ))}
        <path
          className={s.thin}
          d="M84 186v-8M96 186v-8M108 186v-8M120 186v-8M132 186v-8M84 250v8M96 250v8M108 250v8M120 250v8M132 250v8M76 198h-62M76 210h-62M76 222h-62M76 234h-62M140 198h66M140 210h66M140 222h66M140 234h66"
        />
        <path className={s.tint} d="M90 200h36v36H90z" />
        <path className={s.line} d="M76 186h64v64H76zM90 200h36v36H90z" />
      </svg>
    </figure>
  );
}

/** A pencil that has just begun a line. */
function Blank() {
  return (
    <figure className={s.figure}>
      <svg viewBox="0 0 220 240" data-print aria-hidden="true" focusable="false">
        <path className={s.thin} d="M20 60h180M20 90h180M20 120h180M20 150h180M20 180h180M20 210h180" />
        <path className={s.strong} d="M20 90c10-14 16-12 14 0s6 8 12-4 12-8 10 2 8 6 14-2 12-6 14 0" />
        <path className={s.tint} d="M84 90l6-15L172 9l9 11-82 66z" />
        <path className={s.line} d="M84 90l6-15L172 9q8-4 12 1t-3 10L99 86zM90 75l9 11M166 14l9 11" />
        <path className={s.dot} d="M84 90l2.2-5.6 3.4 4.2z" />
      </svg>
    </figure>
  );
}

const PLATES: Record<string, (props: PlateProps) => React.ReactNode> = {
  degree: Years,
  now: Built,
  subjects: Subjects,
  ambition: Blank,
};

/** The left page of a chapter. */
export function Plate(props: PlateProps & { first: boolean }) {
  const Drawn = props.first ? Contents : (PLATES[props.chapter.id] ?? Blank);
  return <Drawn {...props} />;
}
