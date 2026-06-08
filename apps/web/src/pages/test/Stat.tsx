import styles from './Test.module.css';

interface Props {
  label: string;
  value: string | number;
  tone?: 'error';
}

export function Stat({ label, value, tone }: Props) {
  return (
    <div className={styles.stat}>
      <div
        className={`${styles.statValue} ${tone === 'error' ? styles.statValueError : ''}`}
      >
        {value}
      </div>
      <div className={styles.statLabel}>{label}</div>
    </div>
  );
}
