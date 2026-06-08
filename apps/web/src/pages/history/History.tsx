import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, type Variants } from 'framer-motion';
import { AppNav } from '../../components/app-nav';
import { Panel } from '../../components/panel';
import { Pill } from '../../components/pill';
import { Button } from '../../components/button';
import { ThemeWidget } from '../../components/theme-widget';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useUser } from '../../hooks/useUser';
import { useMyTests, useTestSummary } from '../../hooks/useMyTests';
import type { TestMode, TestListRecord } from '../../lib/api';
import styles from './History.module.css';

const MODE_FILTERS: (TestMode | 'all')[] = [
  'all', 'time', 'words', 'quote', 'zen', 'numbers', 'code', 'custom',
];
const HISTORY_LIMIT = 200;

const containerVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1, y: 0,
    transition: {
      duration: 0.35,
      ease: [0.2, 0, 0, 1],
      when: 'beforeChildren',
      staggerChildren: 0.04,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.2, 0, 0, 1] } },
};

export default function History() {
  const navigate = useNavigate();
  const { user, loading: userLoading } = useUser();
  const isMobile = useIsMobile();
  const [filter, setFilter] = useState<TestMode | 'all'>('all');

  useEffect(() => {
    if (!userLoading && !user) navigate('/login', { replace: true });
  }, [userLoading, user, navigate]);

  const { tests, loading } = useMyTests({
    limit: HISTORY_LIMIT,
    mode: filter === 'all' ? undefined : filter,
    enabled: !!user,
  });
  const { summary: totals } = useTestSummary({ enabled: !!user });

  if (userLoading || !user) {
    return (
      <div className={styles.page}>
        <div className={styles.loadingState}>Loading...</div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <AppNav current="history" />

      <motion.section
        className={styles.heading}
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        <motion.div className={styles.eyebrow} variants={itemVariants}>history</motion.div>
        <motion.h1 className={styles.title} variants={itemVariants}>
          Every test, ever.
        </motion.h1>
        <motion.p className={styles.sub} variants={itemVariants}>
          Your last {totals.totalTests}&nbsp;tests. Best:&nbsp;
          <strong>{totals.bestWpm}&nbsp;wpm</strong> at&nbsp;
          <strong>{totals.bestWpmAcc}% accuracy</strong>.
        </motion.p>
      </motion.section>

      {/* Mode filter pill row */}
      <div className={styles.filterRow}>
        {MODE_FILTERS.map((m) => (
          <Pill key={m} active={m === filter} onClick={() => setFilter(m)}>
            {m}
          </Pill>
        ))}
      </div>

      {loading ? (
        <Panel className={styles.empty}><div className={styles.loadingState}>Loading...</div></Panel>
      ) : tests.length === 0 ? (
        <Panel className={styles.empty}>
          <div className={styles.emptyHead}>
            {filter === 'all' ? 'No tests yet.' : `No ${filter} tests yet.`}
          </div>
          <p className={styles.emptySub}>
            Take one and it lands here.
          </p>
          <Button
            variant="primary"
            onClick={() => navigate('/test')}
            disabled={isMobile}
            title={isMobile ? 'Typing tests are desktop only' : undefined}
          >
            {isMobile ? 'Desktop only' : 'Type now →'}
          </Button>
        </Panel>
      ) : (
        <Panel className={styles.table}>
          {/* table header */}
          <div className={`${styles.row} ${styles.rowHead}`}>
            <span>Mode</span>
            <span className={styles.colNum}>WPM</span>
            <span className={styles.colNum}>Raw</span>
            <span className={styles.colNum}>Acc</span>
            <span className={styles.colNum}>Consist.</span>
            <span className={styles.colNum}>Time</span>
            <span className={styles.colNum}>When</span>
          </div>

          {tests.map((t) => (
            <HistoryRow key={t.id} test={t} />
          ))}
        </Panel>
      )}

      <ThemeWidget position="bottom-right" isLoggedIn />
    </div>
  );
}

function HistoryRow({ test }: { test: TestListRecord }) {
  return (
    <div className={styles.row}>
      <div className={styles.mode}>{test.mode}</div>
      <div className={styles.colNum}>
        <span className="tr-tnum">{Math.round(test.wpm)}</span>
      </div>
      <div className={`${styles.colNum} ${styles.colMuted}`}>
        <span className="tr-tnum">{Math.round(test.rawWpm)}</span>
      </div>
      <div className={`${styles.colNum} ${styles.colMuted}`}>
        <span className="tr-tnum">{test.accuracy.toFixed(1)}</span>%
      </div>
      <div className={`${styles.colNum} ${styles.colMuted}`}>
        <span className="tr-tnum">{Math.round(test.consistency)}</span>%
      </div>
      <div className={`${styles.colNum} ${styles.colMuted}`}>
        <span className="tr-tnum">{formatDuration(test.duration)}</span>
      </div>
      <div className={`${styles.colNum} ${styles.colMuted}`} title={new Date(test.createdAt).toLocaleString()}>
        {formatRel(test.createdAt)}
      </div>
    </div>
  );
}

function formatDuration(sec: number) {
  if (sec < 60) return `${Math.round(sec)}s`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatRel(iso: string) {
  const date = new Date(iso);
  const diff = (Date.now() - date.getTime()) / 1000;
  if (diff < 60)        return 'just now';
  if (diff < 3600)      return `${Math.floor(diff / 60)}m`;
  if (diff < 86400)     return `${Math.floor(diff / 3600)}h`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}d`;
  return date.toLocaleDateString();
}
