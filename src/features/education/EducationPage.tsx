import type { Education, SiteCopy } from '@/content/schema';
import styles from '@/components/ui/prose.module.css';
import { StageAnchor } from '@/stage/StageAnchor';
import { StageLink } from '@/stage/navigation';

export interface EducationPageProps {
  education: Education;
  copy: SiteCopy['education'];
  projectNames: Record<string, string>;
}

export function EducationPage({ education, copy, projectNames }: EducationPageProps) {
  return (
    <>
      <header className={styles.hero}>
        <div>
          <h1>{copy.title}</h1>
          <p>
            {education.degree} in {education.branch}, {education.institution}, {education.startYear}–{education.endYear}.
          </p>
          <p>
            {education.year}, {education.semester.toLowerCase()}. Expected graduation: {education.endYear}.
          </p>
        </div>
        <StageAnchor id="education" theme="education" className={styles.form} />
      </header>
      <div className={styles.body}>
        {education.chapters.map((chapter) => (
          <section key={chapter.id}>
            <h2>{chapter.title}</h2>
            {chapter.body.map((text) => (
              <p key={text}>{text}</p>
            ))}
            {chapter.topics.map((topic) => (
              <div key={topic.name}>
                <h3>{topic.name}</h3>
                <p>{topic.note}</p>
                {topic.project && projectNames[topic.project] ? (
                  <StageLink href={`/projects/${topic.project}`}>{projectNames[topic.project]}</StageLink>
                ) : null}
              </div>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}
