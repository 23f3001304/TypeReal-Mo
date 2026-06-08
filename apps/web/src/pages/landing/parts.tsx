/**
 * Tiny reusable pieces for the landing page: section headers, stat blocks,
 * the quality-bar item, the theme card preview, and the two theme icons.
 */

import styles from './Landing.module.css';

export function SectionHeader({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
}) {
  return (
    <header className={styles.sectionHeader}>
      <div className={styles.eyebrow}>{eyebrow}</div>
      <h2 className={styles.sectionTitle}>{title}</h2>
      <p className={styles.sectionSub} dangerouslySetInnerHTML={{ __html: subtitle }} />
    </header>
  );
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.stat}>
      <div className={styles.statValue} dangerouslySetInnerHTML={{ __html: value }} />
      <div className={styles.statLabel}>{label}</div>
    </div>
  );
}

export function BarItem({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.barItem}>
      <div className={styles.barLabel}>{label}</div>
      <div className={styles.barValue} dangerouslySetInnerHTML={{ __html: value }} />
    </div>
  );
}

export function ThemeCard({
  name,
  tag,
  swatches,
}: {
  name: string;
  tag: string;
  swatches: [string, string, string, string];
}) {
  return (
    <div className={styles.themeCard}>
      <div className={styles.themeSwatches}>
        {swatches.map((c) => (
          <span key={c} className={styles.themeSwatch} style={{ background: c }} />
        ))}
      </div>
      <div className={styles.themeName}>{name}</div>
      <div className={styles.themeTag}>{tag}</div>
    </div>
  );
}

export function SunIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <circle cx="8" cy="8" r="3" />
      <path d="M8 1.5v1.5M8 13v1.5M1.5 8h1.5M13 8h1.5M3.5 3.5l1 1M11.5 11.5l1 1M3.5 12.5l1-1M11.5 4.5l1-1" />
    </svg>
  );
}

export function MoonIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M13.5 9.5A6 6 0 0 1 6.5 2.5a6 6 0 1 0 7 7Z" />
    </svg>
  );
}

export function formatElapsed(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}
