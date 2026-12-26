import type { SiteCopy, SkillCluster } from '@/content/schema';
import styles from '@/components/ui/prose.module.css';
import { StageAnchor } from '@/stage/StageAnchor';
import { StageLink } from '@/stage/navigation';

export interface SkillsPageProps {
  clusters: SkillCluster[];
  copy: SiteCopy['skills'];
  projectNames: Record<string, string>;
}

export function SkillsPage({ clusters, copy, projectNames }: SkillsPageProps) {
  return (
    <>
      <header className={styles.hero}>
        <div>
          <h1>{copy.title}</h1>
          <p>{copy.introduction}</p>
        </div>
        <StageAnchor id="skills" theme="skills" className={styles.form} />
      </header>
      <div className={styles.body}>
        {clusters.map((cluster) => (
          <section key={cluster.slug}>
            <h2>{cluster.name}</h2>
            <p>{cluster.summary}</p>
            <ul role="list">
              {cluster.items.map((item) => (
                <li key={item.id}>
                  <h3>{item.name}</h3>
                  <p>{item.usage}</p>
                  {item.projects
                    .filter((slug) => projectNames[slug])
                    .map((slug) => (
                      <StageLink key={slug} href={`/projects/${slug}`}>
                        {projectNames[slug]}{' '}
                      </StageLink>
                    ))}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
