/**
 * Small pieces lifted out of Dashboard.tsx: stat panels, the recent-test
 * row, the empty-state illustration, and the quick-link card. Co-located
 * with the page so they only get pulled in by Dashboard's bundle.
 */

import { Link } from 'react-router-dom';
import { motion, type Variants } from 'framer-motion';
import { Panel } from '../../components/panel';
import type { TestListRecord } from '../../lib/api';
import styles from './Dashboard.module.css';

export const itemVariants: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.2, 0, 0, 1] } },
};

export const containerVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1, y: 0,
    transition: {
      duration: 0.35,
      ease: [0.2, 0, 0, 1],
      when: 'beforeChildren',
      staggerChildren: 0.06,
    },
  },
};

export function firstName(displayName: string): string {
  return displayName.split(' ')[0] ?? displayName;
}

export function formatRel(iso: string): string {
  const date = new Date(iso);
  const diff = (Date.now() - date.getTime()) / 1000;
  if (diff < 60)        return 'just now';
  if (diff < 3600)      return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400)     return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}d ago`;
  return date.toLocaleDateString();
}

interface StatPanelProps {
  label: string;
  value: string | number;
  muted?: boolean;
}

export function StatPanel({ label, value, muted = false }: StatPanelProps) {
  return (
    <motion.div variants={itemVariants}>
      <Panel className={styles.statPanel}>
        <div className={`${styles.statValue} ${muted ? styles.statValueMuted : ''}`}>
          <span className="tr-tnum">{value}</span>
        </div>
        <div className={styles.statLabel}>{label}</div>
      </Panel>
    </motion.div>
  );
}

export function RecentTestRow({ test }: { test: TestListRecord }) {
  return (
    <div className={styles.testRow}>
      <div className={styles.testMode}>{test.mode}</div>
      <div className={styles.testWpm}>
        <span className="tr-tnum">{Math.round(test.wpm)}</span>
        <span className={styles.testUnit}>wpm</span>
      </div>
      <div className={styles.testAcc}>
        <span className="tr-tnum">{test.accuracy.toFixed(1)}</span>%
      </div>
      <div className={styles.testTime}>{formatRel(test.createdAt)}</div>
    </div>
  );
}

export function EmptyTestsIllustration() {
  return (
    <div className={styles.emptyIllustration} aria-hidden>
      <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
        <rect x="6" y="10" width="36" height="28" rx="4"
          stroke="var(--tr-color-border-strong)" strokeWidth="1.5" />
        <line x1="14" y1="20" x2="34" y2="20"
          stroke="var(--tr-color-fg-dim)" strokeWidth="1.5" />
        <line x1="14" y1="26" x2="28" y2="26"
          stroke="var(--tr-color-fg-dim)" strokeWidth="1.5" />
        <rect x="14" y="30" width="2.5" height="6"
          fill="var(--tr-color-accent)" />
      </svg>
    </div>
  );
}

interface QuickLinkProps {
  to: string;
  title: string;
  sub: string;
  soon?: boolean;
  disabled?: boolean;
}

export function QuickLink({ to, title, sub, soon = false, disabled = false }: QuickLinkProps) {
  const inner = (
    <>
      <div className={styles.quickHead}>
        <span className={styles.quickTitle}>{title}</span>
        {soon && <span className={styles.quickTag}>soon</span>}
        {disabled && <span className={styles.quickTag}>desktop</span>}
      </div>
      <p className={styles.quickSub}>{sub}</p>
    </>
  );
  return soon || disabled ? (
    <div className={`${styles.quickCard} ${styles.quickCardSoon}`} aria-disabled>
      {inner}
    </div>
  ) : (
    <Link to={to} className={styles.quickCard}>{inner}</Link>
  );
}
