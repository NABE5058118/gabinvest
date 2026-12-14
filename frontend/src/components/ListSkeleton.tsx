import styles from '@styles/ListSkeleton.module.css';

type ListSkeletonProps = {
  count?: number;
};

export default function ListSkeleton({ count = 3 }: ListSkeletonProps) {
  return (
    <div className={styles.root} role="status" aria-live="polite">
      <span className={styles.srOnly}>Загрузка…</span>
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className={styles.card} aria-hidden="true">
          <div className={styles.header}>
            <span className={styles.title} />
            <span className={styles.pill} />
          </div>
          <span className={styles.line} />
          <span className={styles.lineShort} />
          <div className={styles.actions}>
            <span className={styles.button} />
            <span className={styles.button} />
          </div>
        </div>
      ))}
    </div>
  );
}
