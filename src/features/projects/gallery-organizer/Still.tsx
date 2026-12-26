import { Photo } from './Photo';
import { SAMPLE_PHOTOS } from './photos';
import styles from './Still.module.css';

/** The photographs of the room for visitors without live 3D: the same pictures, lying where the scene has them. */
export function Still({ ids, wall = false }: { ids: readonly string[]; wall?: boolean }) {
  return (
    <div className={wall ? styles.wall : styles.loose}>
      {ids.map((id, i) => {
        const photo = SAMPLE_PHOTOS.find((candidate) => candidate.id === id);
        return photo ? <Photo key={`${id}${i}`} photo={photo} silent /> : null;
      })}
    </div>
  );
}
