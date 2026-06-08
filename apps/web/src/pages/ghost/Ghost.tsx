import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AppNav } from '../../components/app-nav';
import { DesktopOnlyNotice } from '../../components/desktop-only';
import { ModeControls } from '../../components/mode-controls';
import { Panel } from '../../components/panel';
import { ThemeWidget } from '../../components/theme-widget';
import { TypingSurface, type LiveStats } from '../../components/typing-surface';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useTypingRunner } from '../../hooks/useTypingRunner';
import { useUser } from '../../hooks/useUser';
import { api, type GhostRun, type TestMode } from '../../lib/api';
import {
  buildGhostSnapshotTrail,
  ghostCursorAt,
  ghostSnapshotCursorAt,
  modeFingerprint,
  type GhostReplayMode,
} from '../../lib/ghost';
import { formatElapsed, formatGap } from '../../lib/typingMode';
import { GhostResultCard } from './GhostResultCard';
import { REPLAY_MODES, REPLAY_MODE_STORAGE, readReplayMode } from './options';
import { Stat } from './Stat';
import styles from './Ghost.module.css';

export default function Ghost() {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <DesktopOnlyNotice
        title="Ghost races need desktop timing."
        body="The ghost cursor is built around keyboard cadence and precise replay timing. Open TypeReal on a desktop or laptop to race your best run."
        primaryTo="/dashboard"
        primaryLabel="Back to dashboard"
        secondaryTo="/"
        secondaryLabel="Home"
      />
    );
  }

  return <GhostDesktop />;
}

function GhostDesktop() {
  const navigate = useNavigate();
  const { user, loading: userLoading } = useUser();

  const runner = useTypingRunner();
  const {
    mode, passage, modeParams, resetKey,
    stats, finished, finalStats, displayStats,
    isTimeBound, timeRemaining,
    handleStats, handleFinish, restart,
    setFinalStats, setFinished,
    buildSubmission,
  } = runner;

  const [replayMode, setReplayMode] = useState<GhostReplayMode>(() => readReplayMode());
  const [ghost, setGhost] = useState<GhostRun | null>(null);
  const [ghostLoading, setGhostLoading] = useState(false);
  const [ghostError, setGhostError] = useState<string | null>(null);
  const [ghostCursor, setGhostCursor] = useState(0);
  const [savedNote, setSavedNote] = useState<'better' | 'noChange' | null>(null);

  useEffect(() => {
    if (!userLoading && !user) navigate('/login', { replace: true });
  }, [userLoading, user, navigate]);

  useEffect(() => {
    localStorage.setItem(REPLAY_MODE_STORAGE, replayMode);
  }, [replayMode]);

  // ---- Fetch the best ghost for this fingerprint ------------------------
  const fingerprint = useMemo(
    () => modeFingerprint(mode as TestMode, modeParams),
    [mode, modeParams],
  );

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setGhostLoading(true);
    setGhostError(null);
    setGhost(null);
    setGhostCursor(0);

    api.bestGhost({ mode: mode as TestMode, fingerprint })
      .then((res) => {
        if (cancelled) return;
        const exact = res.ghost
          && modeFingerprint(res.ghost.mode, res.ghost.modeParams) === fingerprint
          ? res.ghost
          : null;
        setGhost(exact);
      })
      .catch((err) => {
        if (cancelled) return;
        setGhostError(err instanceof Error ? err.message : 'Could not load ghost.');
      })
      .finally(() => {
        if (!cancelled) setGhostLoading(false);
      });

    return () => { cancelled = true; };
  }, [user, mode, fingerprint]);

  // Reset ghost cursor when the test restarts.
  useEffect(() => {
    setGhostCursor(0);
    setSavedNote(null);
  }, [resetKey]);

  // ---- Drive ghost cursor from elapsed time -----------------------------
  const ghostSnapshotTrail = useMemo(
    () => (ghost && replayMode === 'snapshot' ? buildGhostSnapshotTrail(ghost) : null),
    [ghost, replayMode],
  );

  const onStatsWithGhost = (s: LiveStats) => {
    handleStats(s);
    if (finished) return;
    if (!ghost) return;

    const targetLength = mode === 'time'
      ? Math.min(ghost.charsTyped, passage.length)
      : passage.length;
    const cursorIndex = replayMode === 'snapshot' && ghostSnapshotTrail
      ? ghostSnapshotCursorAt(ghostSnapshotTrail, ghost.charsTyped, targetLength, s.elapsedSec)
      : ghostCursorAt(ghost, targetLength, s.elapsedSec);
    setGhostCursor(cursorIndex);
  };

  // ---- Submit + re-fetch ghost if we beat the prior best ----------------
  const submittedRef = useRef<LiveStats | null>(null);
  useEffect(() => {
    if (!finished || !finalStats || !user) return;
    if (submittedRef.current === finalStats) return;
    submittedRef.current = finalStats;

    void api.submitTest({ ...buildSubmission(finalStats), mode: mode as TestMode })
      .then(() => api.bestGhost({ mode: mode as TestMode, fingerprint }))
      .then((res) => {
        const nextGhost = res.ghost
          && modeFingerprint(res.ghost.mode, res.ghost.modeParams) === fingerprint
          ? res.ghost
          : null;
        const beat = Boolean(nextGhost && (!ghost || nextGhost.id !== ghost.id));
        setGhost(nextGhost);
        setSavedNote(beat ? 'better' : 'noChange');
      })
      .catch(() => { /* fail-quiet */ });
    // setFinalStats/setFinished are stable; they are pulled in so the
    // exhaustive-deps lint doesn't complain about the wrapped functions.
    void setFinalStats; void setFinished;
  }, [finished, finalStats, user, mode, fingerprint, ghost, buildSubmission, setFinalStats, setFinished]);

  // Show ghost caret only after the user has actually started typing.
  const liveGhostCursor =
    !finished && ghost && displayStats.elapsedSec > 0 ? ghostCursor : null;

  if (userLoading || !user) {
    return (
      <div className={styles.page}>
        <div className={styles.loadingState}>Loading...</div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <AppNav current="ghost" />

      <section className={styles.head}>
        <div className={styles.eyebrow}>ghost</div>
        <h1 className={styles.title}>Race your best self.</h1>
        <p className={styles.sub}>
          Your fastest clean run for this mode shows up as a second cursor.
          Catch it, pass it, set the new ghost.
        </p>
      </section>

      <ModeControls
        runner={runner}
        classes={{ modeRow: styles.modeRow, subRow: styles.subRow, modeDivider: styles.modeDivider }}
      />

      <Panel className={styles.ghostPanel}>
        <div className={styles.ghostMeta}>
          <span className={styles.ghostSwatch} aria-hidden />
          <div>
            <div className={styles.ghostLabel}>your ghost</div>
            <div className={styles.ghostName}>
              {ghostLoading
                ? 'Loading best run...'
                : ghost
                  ? `${Math.round(ghost.wpm)} wpm · ${ghost.accuracy.toFixed(1)}%`
                  : 'No ghost for this exact setup yet. Finish one run to set it.'}
            </div>
          </div>
        </div>
        {ghost && (
          <div className={styles.ghostStamp}>
            best on {new Date(ghost.createdAt).toLocaleDateString()} · {Math.round(ghost.duration)}s
          </div>
        )}
        {ghost && (
          <div className={styles.replayControl} aria-label="Ghost replay mode">
            {REPLAY_MODES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`${styles.replayButton} ${replayMode === item.id ? styles.replayButtonActive : ''}`}
                aria-pressed={replayMode === item.id}
                onClick={() => {
                  setReplayMode(item.id);
                  setGhostCursor(0);
                  restart();
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
        {ghostError && <div className={styles.error}>{ghostError}</div>}
      </Panel>

      <section className={styles.statsStrip}>
        <Stat label="wpm" value={displayStats.wpm} />
        <Stat label="acc" value={`${displayStats.accuracy.toFixed(1)}%`} />
        <Stat
          label={isTimeBound && !finished ? 'left' : 'time'}
          value={formatElapsed(isTimeBound && !finished ? timeRemaining : displayStats.elapsedSec)}
        />
        <Stat label="ghost" value={ghost ? `${Math.round(ghost.wpm)}` : '--'} tone="ghost" />
        <Stat
          label="gap"
          value={ghost ? formatGap(displayStats.charsTyped - ghostCursor) : 'no ghost'}
          tone={ghost ? (displayStats.charsTyped >= ghostCursor ? 'ahead' : 'behind') : undefined}
        />
      </section>

      <section className={styles.surfaceShell}>
        <AnimatePresence mode="wait">
          {finished ? (
            <motion.div
              key="result"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ type: 'spring', stiffness: 280, damping: 24 }}
            >
              <GhostResultCard
                stats={finalStats ?? stats}
                ghost={ghost}
                savedNote={savedNote}
                onRestart={restart}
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
                onStats={onStatsWithGhost}
                onFinish={handleFinish}
                ghostCursorIndex={liveGhostCursor}
                showGhostTrail
              />
              <div className={styles.duelLegend}>
                <span><span className={`${styles.swatch} ${styles.swatchYou}`} /> you</span>
                <span><span className={`${styles.swatch} ${styles.swatchGhost}`} /> ghost</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {!finished && (
        <div className={styles.hint}>
          <kbd className={styles.kbd}>Tab</kbd> to restart any time
        </div>
      )}

      <ThemeWidget position="bottom-right" isLoggedIn />
    </div>
  );
}
