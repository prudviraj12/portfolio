import type { Project } from '@/content/schema';
import type { ProjectViewProps } from '../registry';
import { Desk } from './Desk';
import { Flow } from './Flow';
import { Opening } from './Opening';
import styles from './OpdTriage.module.css';

const ROWS = 5;
/** 85 emergencies in the evaluation. Each group has its own shape, so colour is never the only difference. */
const OUTCOMES = [
  { kind: 'rated', count: 72, label: 'rated Level 1 or 2' },
  { kind: 'review', count: 5, label: 'sent to a nurse for review' },
  { kind: 'missed', count: 8, label: 'missed' },
] as const;

function OutcomeMark({ kind }: { kind: (typeof OUTCOMES)[number]['kind'] }) {
  if (kind === 'missed') return <path d="m-6-6 12 12M6-6-6 6" className={styles.missed} />;
  return <circle r={kind === 'review' ? 5.75 : 7} className={styles[kind]} />;
}

function EmergencyChart() {
  const marks = OUTCOMES.flatMap(({ kind, count }) => Array.from({ length: count }, () => kind));
  const columns = Math.ceil(marks.length / ROWS);
  return (
    <figure className={styles.chart}>
      <svg
        viewBox={`0 0 ${columns * 20} ${ROWS * 20}`}
        role="img"
        aria-label="85 emergencies, one mark each. 72 were rated Level 1 or 2, 5 were sent to a nurse for review and 8 were missed."
      >
        {marks.map((kind, i) => (
          <g
            key={`${kind}-${i}`}
            transform={`translate(${Math.floor(i / ROWS) * 20 + 10} ${(i % ROWS) * 20 + 10})`}
          >
            <OutcomeMark kind={kind} />
          </g>
        ))}
      </svg>
      <figcaption>
        <ul role="list">
          {OUTCOMES.map(({ kind, count, label }) => (
            <li key={kind}>
              <svg viewBox="-10 -10 20 20" width="20" height="20" aria-hidden="true" focusable="false">
                <OutcomeMark kind={kind} />
              </svg>
              <span>
                <strong>{count}</strong> {label}
              </span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}

function Evidence({ evidence }: { evidence: Project['evidence'] }) {
  const [lead, ...others] = evidence.figures;
  return (
    <section className={styles.evidence} aria-labelledby="evidence">
      <h2 id="evidence">{evidence.title}</h2>
      {lead ? (
        <div className={styles.lead}>
          <p className={styles.number}>{lead.value}</p>
          <p className={styles.figure}>
            <strong>{lead.label}</strong>
            <span>{lead.detail}</span>
          </p>
        </div>
      ) : null}
      {/* The drawing belongs to exactly this result. If the figure is ever edited, it steps aside. */}
      {lead?.value === '90.59%' ? <EmergencyChart /> : null}
      <div className={styles.meaning}>
        {evidence.body.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </div>
      <div className={styles.rest}>
        {others.map((figure) => (
          <p key={figure.label} className={styles.figure}>
            <b>{figure.value}</b>
            <strong>{figure.label}</strong>
            <span>{figure.detail}</span>
          </p>
        ))}
        {evidence.source ? <p className={styles.source}>{evidence.source}</p> : null}
      </div>
    </section>
  );
}

/** White, blue and red. Everything on this page hangs on one line. */
export default function OpdTriage({ project }: ProjectViewProps) {
  const { problem, build, evidence, lessons } = project;
  return (
    <>
      <Opening project={project} />
      <div className={styles.paper} data-stage-cover="light">
        <section className={styles.problem} aria-labelledby="problem">
          {problem.body.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </section>

        <Desk demo={project.demo} />

        <section className={styles.build} aria-labelledby="build">
          <h2 id="build">
            {build.title.split(/(?<=\.)\s+/).map((sentence) => (
              <span key={sentence}>{sentence} </span>
            ))}
          </h2>
          {build.flow.length ? <Flow steps={build.flow} /> : null}
          <div className={styles.explained}>
            <div className={styles.prose}>
              {build.body.map((text) => (
                <p key={text}>{text}</p>
              ))}
            </div>
            {build.stack.length ? (
              <dl className={styles.stack}>
                {build.stack.map((item) => (
                  <div key={item.name}>
                    <dt>{item.name}</dt>
                    <dd>{item.purpose}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
        </section>

        <Evidence evidence={evidence} />

        {lessons.length ? (
          <section className={styles.lessons} aria-labelledby="lessons">
            <h2 id="lessons">What I took from it</h2>
            <div>
              {lessons.map((lesson) => (
                <article key={lesson.title}>
                  <h3>{lesson.title}</h3>
                  <p>{lesson.body}</p>
                </article>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </>
  );
}
