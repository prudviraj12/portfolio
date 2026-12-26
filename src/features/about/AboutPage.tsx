import type { Availability, Profile } from '@/content/schema';
import styles from '@/components/ui/prose.module.css';
import { StageAnchor } from '@/stage/StageAnchor';

export function AboutPage({ profile, availability }: { profile: Profile; availability: Availability }) {
  return (
    <>
      <header className={styles.hero}>
        <div>
          <h1>{profile.fullName}</h1>
          <p>
            {profile.city} · {profile.degreeShort}
          </p>
          <p>{profile.languages.join(', ')}</p>
          <p>{profile.interests.join(', ')}</p>
          <p>
            {availability.label}: {availability.openTo.join(', ')}
          </p>
        </div>
        <StageAnchor id="about" theme="about" className={styles.form} />
      </header>
      <div className={styles.body}>
        <h2>{profile.statement.join(' ')}</h2>
        <p>{profile.introduction}</p>
        {profile.story.map((part) => (
          <section key={part.id}>
            <h3>{part.title}</h3>
            <p>{part.body}</p>
          </section>
        ))}
        <p>“{profile.motto}”</p>
      </div>
    </>
  );
}
