import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { DesktopOnlyNotice } from '../../components/desktop-only';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useUser } from '../../hooks/useUser';
import {
  api,
  type DuelResult,
  type MatchProgress,
  type MatchRecord,
  type MatchState,
} from '../../lib/api';
import { CreateDuel } from './CreateDuel';
import { DuelRoom } from './DuelRoom';
import { ZERO_PROGRESS, expireRoomOverSocket, isExpiredStatus } from './helpers';
import { useDuelSocket } from './useDuelSocket';
import type { ExpireReason } from './types';
import styles from './Duel.module.css';

export default function Duel() {
  const isMobile = useIsMobile();
  if (isMobile) {
    return (
      <DesktopOnlyNotice
        title="Duels are desktop only."
        body="A fair duel needs a real keyboard and stable cursor timing. Create or join duel rooms from a desktop or laptop."
        primaryTo="/dashboard"
        primaryLabel="Back to dashboard"
        secondaryTo="/"
        secondaryLabel="Home"
      />
    );
  }
  return <DuelDesktop />;
}

function DuelDesktop() {
  const { roomCode } = useParams();
  const navigate = useNavigate();
  const { user, loading: userLoading } = useUser();

  // No room code → "create a duel" landing. Hooks below MUST still run before
  // we hit any early-return, but they're harmless without a room code.
  const [match, setMatch] = useState<MatchRecord | null>(null);
  const [state, setState] = useState<MatchState | null>(null);
  const [selfProgress, setSelfProgress] = useState<MatchProgress>(ZERO_PROGRESS);
  const [opponentProgress, setOpponentProgress] = useState<MatchProgress>(ZERO_PROGRESS);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [results, setResults] = useState<DuelResult[]>([]);
  const [winner, setWinner] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(roomCode));
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [expiring, setExpiring] = useState(false);
  const [creatingNewRoom, setCreatingNewRoom] = useState(false);
  const [clockTick, setClockTick] = useState(0);

  const markDuelExpired = useCallback((reason?: ExpireReason) => {
    const finishedAt = new Date().toISOString();
    setCountdown(null);
    setWinner(null);
    setResults([]);
    setNotice(reason === 'idle'
      ? 'Duel expired after 20 minutes of inactivity.'
      : 'Duel room deleted by the creator.');
    setState((prev) => prev ? { ...prev, status: 'EXPIRED', countdownStarted: false } : prev);
    setMatch((prev) => prev ? { ...prev, status: 'EXPIRED', finishedAt } : prev);
  }, []);

  const socket = useDuelSocket({
    setState, setMatch, setSelfProgress, setOpponentProgress,
    setCountdown, setNotice, setError, setResults, setWinner,
    onExpired: markDuelExpired,
  });

  useEffect(() => {
    if (!userLoading && !user) navigate('/login', { replace: true });
  }, [userLoading, user, navigate]);

  useEffect(() => {
    if (!roomCode || !user) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    api.matchByCode(roomCode)
      .then(({ match: next }) => {
        if (cancelled) return;
        setMatch(next);
        setResults(next.results ?? []);
        setWinner(next.winner ?? null);
        if (isExpiredStatus(next.status) || next.status === 'FINISHED') return;
        socket.connect(next.roomCode);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Could not load duel.');
      })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => {
      cancelled = true;
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomCode, user?.id]);

  // 250ms wall clock for the live timer in the stats strip.
  useEffect(() => {
    const id = window.setInterval(() => setClockTick((n) => n + 1), 250);
    return () => window.clearInterval(id);
  }, []);

  const updateRoomOptions = (mode: Parameters<typeof socket.emit>[0] extends infer _ ? string : never, modeParams: Record<string, unknown>) => {
    socket.emit('match:update_options', { mode, modeParams });
  };
  const setReady    = (ready: boolean) => socket.emit('match:set_ready', { ready });
  const startDuel   = ()                => socket.emit('match:start');
  const sendKey     = useCallback((key: string) => socket.emit('match:keystroke', { k: key }), [socket]);
  const finishSelf  = useCallback(()             => socket.emit('match:finish'),                [socket]);

  const expireDuel = async () => {
    if (!roomCode) return;
    setExpiring(true);
    setError(null);
    try {
      if (socket.isConnected() && socket.socketRef.current) {
        const response = await expireRoomOverSocket(socket.socketRef.current);
        if (!response.ok) throw new Error(response.error);
        markDuelExpired('creator');
        return;
      }
      const { match: expiredMatch } = await api.expireMatch(roomCode);
      setMatch(expiredMatch);
      markDuelExpired('creator');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete duel room.');
    } finally {
      setExpiring(false);
    }
  };

  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

  const createNewRoom = async () => {
    if (creatingNewRoom) return;
    setCreatingNewRoom(true);
    setError(null);
    try {
      const { match: next } = await api.createMatch({});
      navigate(`/duel/${next.roomCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create duel.');
    } finally {
      setCreatingNewRoom(false);
    }
  };

  if (userLoading || !user) {
    return (
      <div className={styles.page}>
        <div className={styles.loadingState}>Loading...</div>
      </div>
    );
  }

  if (!roomCode) return <CreateDuel />;

  const active = state?.status === 'ACTIVE';
  const elapsedSec = active && state?.startedAt
    ? Math.max(0, (Date.now() - new Date(state.startedAt).getTime()) / 1000)
    : 0;
  void clockTick;

  return (
    <DuelRoom
      roomCode={roomCode}
      user={user}
      match={match}
      state={state}
      selfProgress={selfProgress}
      opponentProgress={opponentProgress}
      countdown={countdown}
      results={results}
      winner={winner}
      loading={loading}
      error={error}
      notice={notice}
      copied={copied}
      expiring={expiring}
      creatingNewRoom={creatingNewRoom}
      elapsedSec={elapsedSec}
      updateRoomOptions={updateRoomOptions as (mode: string, modeParams: Record<string, unknown>) => void}
      setReady={setReady}
      startDuel={startDuel}
      expireDuel={expireDuel}
      copyLink={copyLink}
      finishSelf={finishSelf}
      sendKey={sendKey}
      createNewRoom={createNewRoom}
    />
  );
}
