import styles from './Ghost.module.css';

interface Props {
  label: string;
  value: string | number;
  tone?: 'ghost' | 'ahead' | 'behind';
}

export function Stat({ label, value, tone }: Props) {
  return (
    <div className={`${styles.stat} ${tone ? styles[`stat_${tone}`] : ''}`}>
      <div className={styles.statValue}>{value}</div>
      <div className={styles.statLabel}>{label}</div>
    </div>
  );
}
