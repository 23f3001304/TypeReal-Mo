import { useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AppNav } from '../../components/app-nav';
import { Button } from '../../components/button';
import { Panel } from '../../components/panel';
import { ThemeWidget } from '../../components/theme-widget';
import { Tutorial } from '../../components/tutorial';
import { useUser } from '../../hooks/useUser';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useTutorial } from '../../hooks/useTutorial';
import { useTestOverview } from '../../hooks/useMyTests';
import type { TutorialScope } from '../../lib/tutorial';
import {
  EmptyTestsIllustration,
  QuickLink,
  RecentTestRow,
  StatPanel,
  containerVariants,
  firstName,
  itemVariants,
} from './parts';
import styles from './Dashboard.module.css';

export default function Dashboard() {
  const navigate = useNavigate();
  const { user, loading } = useUser();
  const isMobile = useIsMobile();

  // ALL hooks run unconditionally before any early-return. `enabled: !!user`
  // makes the data hook a no-op for anonymous visitors.
  const {
    summary: stats,
    recent,
    loading: testsLoading,
  } = useTestOverview({ recentLimit: 5, enabled: !!user });

  useEffect(() => {
    if (!loading && !user) navigate('/login', { replace: true });
  }, [loading, user, navigate]);

  // Tutorial scope stays null until /me resolves; null = no-op.
  const tutorialScope = useMemo<TutorialScope | null>(
    () => (user ? { kind: 'authed', userId: user.id } : null),
    [user],
  );
  const tutorial = useTutorial(tutorialScope);

  if (loading || !user) {
    return <div className={styles.page}><div className={styles.loadingState}>Loading...</div></div>;
  }

  return (
    <div className={styles.page}>
      <AppNav current="dashboard" />

      <motion.section
        className={styles.welcome}
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        <motion.div className={styles.eyebrow} variants={itemVariants}>welcome back</motion.div>
        <motion.h1 className={styles.title} variants={itemVariants}>
          {firstName(user.displayName)}.
        </motion.h1>
        <motion.p className={styles.sub} variants={itemVariants}>
          Pick a mode and stack a fresh result, or peek at the numbers below.
        </motion.p>

        <motion.div className={styles.heroCtas} variants={itemVariants} data-tour="dashboard-cta">
          <Button
            variant="primary"
            onClick={() => navigate('/test')}
            disabled={isMobile}
            title={isMobile ? 'Typing tests are desktop only' : undefined}
          >
            {isMobile ? 'Tests desktop only' : 'Start a test →'}
          </Button>
          <Button
            onClick={() => navigate('/duel')}
            disabled={isMobile}
            title={isMobile ? 'Duels are desktop only' : undefined}
          >
            {isMobile ? 'Duel desktop only' : 'Challenge a friend'}
          </Button>
          <Button
            onClick={() => navigate('/ghost')}
            disabled={isMobile}
            title={isMobile ? 'Ghost races are desktop only' : undefined}
          >
            {isMobile ? 'Ghost desktop only' : 'Race your ghost'}
          </Button>
          <button type="button" className={styles.tutorialLink} onClick={tutorial.reopen}>
            Get tutorial
          </button>
        </motion.div>
      </motion.section>

      <motion.section
        className={styles.statsGrid}
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        data-tour="dashboard-stats"
      >
        <StatPanel label="Best WPM"      value={stats.bestWpm}       muted={stats.totalTests === 0} />
        <StatPanel label="Avg WPM"       value={stats.avgWpm}        muted={stats.totalTests === 0} />
        <StatPanel label="Best accuracy" value={`${stats.bestAcc}%`} muted={stats.totalTests === 0} />
        <StatPanel label="Tests run"     value={stats.totalTests}    muted={stats.totalTests === 0} />
      </motion.section>

      <motion.section
        className={styles.section}
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        data-tour="dashboard-recent"
      >
        <header className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Recent tests</h2>
          {recent.length > 0 && (
            <Link to="/history" className={styles.sectionLink}>View all →</Link>
          )}
        </header>

        {testsLoading ? (
          <Panel className={styles.emptyPanel}>
            <div className={styles.loadingState}>Loading...</div>
          </Panel>
        ) : recent.length === 0 ? (
          <Panel className={styles.emptyPanel}>
            <EmptyTestsIllustration />
            <div className={styles.emptyText}>
              <div className={styles.emptyTitle}>No tests yet.</div>
              <p className={styles.emptySub}>Take your first one and your history fills in here.</p>
            </div>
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
          <Panel className={styles.testList}>
            {recent.map((t) => <RecentTestRow key={t.id} test={t} />)}
          </Panel>
        )}
      </motion.section>

      <motion.section
        className={styles.section}
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        <header className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Quick links</h2>
        </header>
        <div className={styles.quickGrid}>
          <QuickLink to="/test"    title="New test" sub={isMobile ? 'Desktop only' : 'Time, words, quote, zen, code'} disabled={isMobile} />
          <QuickLink to="/themes"  title="Themes"   sub="Build your palette" />
          <QuickLink to="/history" title="History"  sub="All your past tests" />
          <QuickLink to="/duel"    title="Duel"     sub={isMobile ? 'Desktop only' : 'Private 1v1 challenge room'} disabled={isMobile} />
          <QuickLink to="/ghost"   title="Ghost"    sub={isMobile ? 'Desktop only' : 'Race against your best run'}  disabled={isMobile} />
        </div>
      </motion.section>

      <ThemeWidget position="bottom-right" isLoggedIn />

      <Tutorial
        open={tutorial.open}
        variant="authed"
        initialIndex={tutorial.initialIndex}
        onClose={tutorial.close}
      />
    </div>
  );
}
