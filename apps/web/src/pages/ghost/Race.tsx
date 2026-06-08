import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AppNav } from '../../components/app-nav';
import { DesktopOnlyNotice } from '../../components/desktop-only';
import { ModeControls } from '../../components/mode-controls';
import { Panel } from '../../components/panel';
import { Pill } from '../../components/pill';
import { ThemeWidget } from '../../components/theme-widget';
import { TypingSurface, type LiveStats } from '../../components/typing-surface';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useTypingRunner } from '../../hooks/useTypingRunner';
import { useUser } from '../../hooks/useUser';
import {
  api,
  ApiError,
  type FriendSummary,
  type GhostRun,
  type TestMode,
} from '../../lib/api';
import { ghostCursorAt, modeFingerprint } from '../../lib/ghost';
import { formatElapsed, formatGap } from '../../lib/typingMode';
import { Stat } from './Stat';
import styles from './Ghost.module.css';

/**
 * Race a friend's best run. Behaves like Ghost mode, but the second cursor
 * is the friend's fastest run on the same exact setup. Their record does
 * not update when you finish a run; if you beat it, we just say so.
 */
export default function Race() {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <DesktopOnlyNotice
        title="Friend races need desktop timing."
        body="A live ghost cursor is built around keyboard cadence and precise timing. Open TypeReal on a desktop or laptop to race a friend."
        primaryTo="/friends"
        primaryLabel="Back to friends"
        secondaryTo="/dashboard"
        secondaryLabel="Dashboard"
      />
    );
  }

  return <RaceDesktop />;
}

function RaceDesktop() {
  const navigate = useNavigate();
  const { friendId = '' } = useParams<{ friendId: string }>();
  const { user, loading: userLoading } = useUser();

  const runner = useTypingRunner();
  const {
    mode, passage, modeParams, resetKey,
    stats, finished, finalStats, displayStats,
    isTimeBound, timeRemaining,
    handleStats, handleFinish, restart,
    buildSubmission,
  } = runner;

  const [friend, setFriend] = useState<FriendSummary | null>(null);
  const [friendMissing, setFriendMissing] = useState(false);

  const [ghost, setGhost] = useState<GhostRun | null>(null);
  const [ghostLoading, setGhostLoading] = useState(false);
  const [ghostError, setGhostError] = useState<string | null>(null);
  const [ghostCursor, setGhostCursor] = useState(0);

  useEffect(() => {
    if (!userLoading && !user) navigate('/login', { replace: true });
  }, [userLoading, user, navigate]);

  // Confirm the user is friends with this id (API enforces this too).
  useEffect(() => {
    if (!user || !friendId) return;
    let cancelled = false;
    api.myFriends()
      .then((res) => {
        if (cancelled) return;
        const match = res.friends.find((f) => f.id === friendId);
        if (match) {
          setFriend(match);
          setFriendMissing(false);
        } else {
          setFriendMissing(true);
        }
      })
      .catch(() => { if (!cancelled) setFriendMissing(true); });
    return () => { cancelled = true; };
  }, [user, friendId]);

  const fingerprint = useMemo(
    () => modeFingerprint(mode as TestMode, modeParams),
    [mode, modeParams],
  );

  // Fetch friend's best run for the current setup. Empty -> they have no
  // matching run yet, which is fine; you can still type, just without a pacer.
  useEffect(() => {
    if (!user || !friendId) return;
    let cancelled = false;
    setGhostLoading(true);
    setGhostError(null);
    setGhost(null);
    setGhostCursor(0);

    api.friendBestRun(friendId, { mode: mode as TestMode, modeParams })
      .then((res) => {
        if (cancelled) return;
        const exact = res.best
          && modeFingerprint(res.best.mode, res.best.modeParams) === fingerprint
          ? res.best
          : null;
        setGhost(exact);
      })
      .catch((err) => {
        if (cancelled) return;
        setGhostError(err instanceof ApiError ? err.message : 'Could not load their best run.');
      })
      .finally(() => {
        if (!cancelled) setGhostLoading(false);
      });

    return () => { cancelled = true; };
  }, [user, friendId, mode, fingerprint]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reset ghost cursor on restart.
  useEffect(() => { setGhostCursor(0); }, [resetKey]);

  const onStatsWithGhost = (s: LiveStats) => {
    handleStats(s);
    if (finished || !ghost) return;
    const targetLength = mode === 'time'
      ? Math.min(ghost.charsTyped, passage.length)
      : passage.length;
    setGhostCursor(ghostCursorAt(ghost, targetLength, s.elapsedSec));
  };

  // Submit the run to your own history (counts towards your stats, not theirs).
  const submittedRef = useRef<LiveStats | null>(null);
  useEffect(() => {
    if (!finished || !finalStats || !user) return;
    if (submittedRef.current === finalStats) return;
    submittedRef.current = finalStats;

    void api.submitTest({ ...buildSubmission(finalStats), mode: mode as TestMode })
      .catch(() => { /* fail-quiet */ });
  }, [finished, finalStats, user, mode, buildSubmission]);

  const liveGhostCursor =
    !finished && ghost && displayStats.elapsedSec > 0 ? ghostCursor : null;

  if (userLoading || !user) {
    return <div className={styles.page}><div className={styles.loadingState}>Loading...</div></div>;
  }

  if (friendMissing) {
    return (
      <div className={styles.page}>
        <AppNav current="friends" />
        <section className={styles.head}>
          <div className={styles.eyebrow}>race</div>
          <h1 className={styles.title}>Not on your friends list.</h1>
          <p className={styles.sub}>
            You can only race a friend's best run after you both add each other.
            Head back and send them a request.
          </p>
        </section>
        <Link to="/friends" className={styles.modeRow} style={{ textDecoration: 'none' }}>
          <Pill active>← back to friends</Pill>
        </Link>
      </div>
    );
  }

  const friendName = friend?.displayName ?? 'friend';
  const beat = finished && ghost && displayStats.wpm >= ghost.wpm;
  const noChange = finished && (!ghost || displayStats.wpm < ghost.wpm);

  return (
    <div className={styles.page}>
      <AppNav current="friends" />

      <section className={styles.head}>
        <div className={styles.eyebrow}>race a friend</div>
        <h1 className={styles.title}>Racing {friendName}'s best run.</h1>
        <p className={styles.sub}>
          Their fastest clean run for this setup runs alongside you. Their record does
          not move when you finish; if you beat it, we just say so.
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
            <div className={styles.ghostLabel}>{friendName}'s best</div>
            <div className={styles.ghostName}>
              {ghostLoading
                ? 'Loading their best run…'
                : ghost
                  ? `${Math.round(ghost.wpm)} wpm · ${ghost.accuracy.toFixed(1)}%`
                  : `${friendName} has no clean run for this exact setup yet.`}
            </div>
          </div>
        </div>
        {ghost && (
          <div className={styles.ghostStamp}>
            set on {new Date(ghost.createdAt).toLocaleDateString()} · {Math.round(ghost.duration)}s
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
        <Stat label="theirs" value={ghost ? `${Math.round(ghost.wpm)}` : '--'} tone="ghost" />
        <Stat
          label="gap"
          value={ghost ? formatGap(displayStats.charsTyped - ghostCursor) : 'no pacer'}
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
              <RaceResult
                friendName={friendName}
                stats={finalStats ?? stats}
                ghost={ghost}
                beat={!!beat}
                noChange={!!noChange}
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
                <span><span className={`${styles.swatch} ${styles.swatchGhost}`} /> {friendName}</span>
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

interface ResultProps {
  friendName: string;
  stats: LiveStats;
  ghost: GhostRun | null;
  beat: boolean;
  noChange: boolean;
  onRestart: () => void;
}

function RaceResult({ friendName, stats, ghost, beat, noChange, onRestart }: ResultProps) {
  const gap = ghost ? Math.round(stats.wpm - ghost.wpm) : null;
  return (
    <Panel className={styles.ghostPanel}>
      <div className={styles.ghostMeta}>
        <span className={styles.ghostSwatch} aria-hidden />
        <div>
          <div className={styles.ghostLabel}>your run</div>
          <div className={styles.ghostName}>
            {Math.round(stats.wpm)} wpm · {stats.accuracy.toFixed(1)}%
          </div>
        </div>
      </div>
      <div className={styles.ghostStamp}>
        {ghost && beat   && `You beat ${friendName} by ${Math.abs(gap ?? 0)} wpm.`}
        {ghost && !beat  && noChange && `${friendName} stays ahead by ${Math.abs(gap ?? 0)} wpm.`}
        {!ghost          && `No pacer to compare against. Your run was saved to your history.`}
      </div>
      <div style={{ display: 'flex', gap: 'var(--tr-space-2)', marginTop: 'var(--tr-space-3)' }}>
        <button type="button" className={styles.replayButton} onClick={onRestart}>Race again</button>
        <Link to="/friends" className={styles.replayButton} style={{ textDecoration: 'none' }}>
          Back to friends
        </Link>
      </div>
    </Panel>
  );
}
