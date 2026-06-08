/**
 * Small presentational pieces shared inside the theme widget's "surface"
 * pane. Pulled out of the main component because the same row/segment shape
 * was duplicated six times inline.
 */

import type { ReactNode } from 'react';
import styles from './styles.module.css';

interface SettingRowProps {
  label: ReactNode;
  value?: ReactNode;
  tour?: string;
  children: ReactNode;
}

export function SettingRow({ label, value, tour, children }: SettingRowProps) {
  return (
    <div className={styles.row} {...(tour ? { 'data-tour': tour } : {})}>
      <div className={styles.rowLabel}>
        <span>{label}</span>
        {value !== undefined && <span className={styles.rowValue}>{value}</span>}
      </div>
      {children}
    </div>
  );
}

interface SegmentProps<T extends string | number> {
  options: readonly T[];
  value: T;
  onChange: (next: T) => void;
  /** Override the label rendered for an option. Defaults to `String(option)`. */
  renderLabel?: (option: T) => ReactNode;
  /** Optional title attribute per option (for accessibility / hover). */
  titleFor?: (option: T) => string;
  ariaLabel?: string;
}

export function Segment<T extends string | number>({
  options,
  value,
  onChange,
  renderLabel,
  titleFor,
  ariaLabel,
}: SegmentProps<T>) {
  return (
    <div className={styles.segment} aria-label={ariaLabel}>
      {options.map((opt) => (
        <button
          key={String(opt)}
          type="button"
          onClick={() => onChange(opt)}
          className={`${styles.segmentBtn} ${value === opt ? styles.segmentBtnActive : ''}`}
          aria-pressed={value === opt}
          {...(titleFor ? { title: titleFor(opt) } : {})}
        >
          {renderLabel ? renderLabel(opt) : String(opt)}
        </button>
      ))}
    </div>
  );
}
