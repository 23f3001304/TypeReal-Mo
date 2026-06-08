import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useUser } from '../../hooks/useUser';
import { useTutorial } from '../../hooks/useTutorial';
import { TypingSurface } from '../../components/typing-surface';
import { ThemeWidget } from '../../components/theme-widget';
import { Tutorial } from '../../components/tutorial';
import { DesktopOnlyNotice } from '../../components/desktop-only';
import { useIsMobile } from '../../hooks/useIsMobile';
import type { TutorialScope } from '../../lib/tutorial';
import { formatElapsed } from '../../lib/typingMode';
import { CustomEditor } from './CustomEditor';
import { ResultCard } from './ResultCard';
import { Stat } from './Stat';
import { TestModeBar } from './TestModeBar';
import { TestNav } from './TestNav';
import { useTestRunner } from './useTestRunner';
import styles from './Test.module.css';

export default function Test() {
  const isMobile = useIsMobile();
  if (isMobile) {
    return (
      <DesktopOnlyNotice
        title="Typing tests need a keyboard."
        body="TypeReal's timing, restart shortcuts, and scoring are tuned for a physical keyboard. Open this page on a desktop or laptop to run tests."
        primaryTo="/"
        primaryLabel="Back home"
        secondaryTo="/login"
        secondaryLabel="Sign in"
      />
    );
  }
  return <TestDesktop />;
}

function TestDesktop() {
  const { user, loading: userLoading } = useUser();

  // Guests get the auto-tutorial on first /test visit (3-day TTL); logged-in
  // users only get it on demand (they already saw it on the dashboard).
  const tutorialScope = useMemo<TutorialScope | null>(() => {
    if (userLoading) return null;
    return user ? { kind: 'authed', userId: user.id } : { kind: 'guest' };
  }, [user, userLoading]);
  const tutorial = useTutorial(tutorialScope, { autoOpen: !userLoading && !user });

  const runner = useTestRunner();
  const {
    mode, passage, resetKey, stats, finished, finalStats,
    isTimeBound, timeRemaining, showCustomEditor, customText,
    setCustomText, setCustomStarted, restart, handleStats, handleFinish, finishZen,
  } = runner;

  return (
    <div className={styles.page}>
      <TestNav signedIn={!!user} onReopenTutorial={tutorial.reopen} />

      {!user && <GuestNotice />}

      <TestModeBar runner={runner} />

      {/* LIVE STATS STRIP */}
      <motion.div
        className={styles.liveStats}
        data-tour="test-stats"
        animate={{ opacity: stats.elapsedSec > 0 || finished ? 1 : 0.4 }}
        transition={{ duration: 0.2 }}
      >
        <Stat label="wpm" value={finished ? (finalStats?.wpm ?? stats.wpm) : stats.wpm} />
        <Stat
          label="acc"
          value={`${(finished ? (finalStats?.accuracy ?? stats.accuracy) : stats.accuracy).toFixed(1)}%`}
        />
        <Stat
          label={isTimeBound && !finished ? 'left' : 'time'}
          value={
            isTimeBound && !finished
              ? formatElapsed(timeRemaining)
              : formatElapsed(finished ? (finalStats?.elapsedSec ?? stats.elapsedSec) : stats.elapsedSec)
          }
        />
      </motion.div>

      {/* SURFACE / RESULT / CUSTOM-EDITOR — picked by AnimatePresence */}
      <section className={styles.surface}>
        <AnimatePresence mode="wait">
          {finished ? (
            <motion.div
              key="result"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ type: 'spring', stiffness: 280, damping: 24 }}
              className={styles.resultWrap}
            >
              <ResultCard
                stats={finalStats ?? stats}
                onRestart={restart}
                isLoggedIn={!!user}
              />
            </motion.div>
          ) : showCustomEditor ? (
            <motion.div
              key="custom-editor"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, ease: [0.2, 0, 0, 1] }}
              className={styles.customWrap}
            >
              <CustomEditor
                text={customText}
                onChange={setCustomText}
                onStart={() => { setCustomStarted(true); restart(); }}
              />
            </motion.div>
          ) : (
            <motion.div
              key={`live-${resetKey}-${mode}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, ease: [0.2, 0, 0, 1] }}
            >
              <TypingSurface
                passage={passage}
                resetKey={resetKey}
                onStats={handleStats}
                onFinish={handleFinish}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {!finished && (
        <div className={styles.hint}>
          <kbd className={styles.kbd}>Tab</kbd> to restart any time
          {mode === 'zen' && (
            <>
              {' · '}
              <button className={styles.hintLink} onClick={finishZen}>finish session</button>
            </>
          )}
          {mode === 'custom' && runner.customStarted && (
            <>
              {' · '}
              <button className={styles.hintLink} onClick={() => setCustomStarted(false)}>edit text</button>
            </>
          )}
        </div>
      )}

      <ThemeWidget position="bottom-right" isLoggedIn={Boolean(user)} />

      <Tutorial
        open={tutorial.open}
        variant="test"
        initialIndex={tutorial.initialIndex}
        onClose={tutorial.close}
      />
    </div>
  );
}

function GuestNotice() {
  return (
    <div className={styles.guestNotice} role="note">
      <div>
        <strong>Duel and Ghost are only available for logged-in users.</strong>
        <span> Sign in to race friends, save history, and race your best run.</span>
      </div>
      <div className={styles.guestNoticeActions}>
        <Link to="/login">Sign in</Link>
        <Link to="/signup">Create account</Link>
      </div>
    </div>
  );
}
