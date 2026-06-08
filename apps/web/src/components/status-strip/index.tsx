import styles from './styles.module.css';

interface Props {
  /** Each segment becomes one dot-separated cell, all caps. */
  segments: string[];
  /** Tone of the final segment (the live state). */
  state?: 'idle' | 'active' | 'success' | 'error';
}

export function StatusStrip({ segments, state = 'idle' }: Props) {
  return (
    <div className={styles.strip} role="status">
      {segments.map((seg, i) => (
        <span key={i} className={i === segments.length - 1 ? styles[state] : undefined}>
          {seg}
          {i < segments.length - 1 ? <span className={styles.dot} aria-hidden> · </span> : null}
        </span>
      ))}
    </div>
  );
}
