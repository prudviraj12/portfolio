import styles from './admin.module.css';

export default function Loading() {
  return (
    <p role="status" className={styles.loading}>
      Loading
    </p>
  );
}
