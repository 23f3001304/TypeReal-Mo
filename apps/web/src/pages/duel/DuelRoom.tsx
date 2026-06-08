/**
 * Active duel room view: room header, mode setup panel, ready/start panel,
 * stats strip, and the typing surface.
 */

import { useNavigate } from 'react-router-dom';
import { AppNav } from '../../components/app-nav';
import { Button } from '../../components/button';
import { Panel } from '../../components/panel';
import { ThemeWidget } from '../../components/theme-widget';
import { TypingSurface } from '../../components/typing-surface';
import type {
  DuelResult,
  MatchProgress,
  MatchRecord,
  MatchState,
} from '../../lib/api';
import { isExpiredStatus } from './helpers';
import { ModeConfigurator } from './ModeConfigurator';
import { PlayerRow } from './PlayerRow';
import { StatsStrip } from './StatsStrip';
import type { DuelMode } from './types';
import styles from './Duel.module.css';

interface DuelRoomProps {
  roomCode: string;
  user: { id: string; displayName: string };
  match: MatchRecord | null;
  state: MatchState | null;
  selfProgress: MatchProgress;
  opponentProgress: MatchProgress;
  countdown: number | null;
  results: DuelResult[];
  winner: string | null;
  loading: boolean;
  error: string | null;
  notice: string | null;
  copied: boolean;
  expiring: boolean;
  creatingNewRoom: boolean;
  elapsedSec: number;
  updateRoomOptions: (mode: DuelMode, modeParams: Record<string, unknown>) => void;
  setReady: (ready: boolean) => void;
  startDuel: () => void;
  expireDuel: () => Promise<void>;
  copyLink: () => Promise<void>;
  finishSelf: () => void;
  sendKey: (key: string) => void;
  createNewRoom: () => void;
}

export function DuelRoom(props: DuelRoomProps) {
  const navigate = useNavigate();
  const {
    roomCode, user, match, state, selfProgress, opponentProgress,
    countdown, results, winner, loading, error, notice, copied, expiring, creatingNewRoom, elapsedSec,
    updateRoomOptions, setReady, startDuel, expireDuel, copyLink, finishSelf, sendKey,
    createNewRoom,
  } = props;

  const self = state?.players.find((p) => p.isYou || p.id === state.youId);
  const opponent = state?.players.find((p) => p.id !== self?.id);
  const matchSelf = match?.players.find((p) => p.isYou || p.id === user.id);
  const matchOpponent = match?.players.find((p) => p.id !== matchSelf?.id);
  const isOwner = Boolean(state?.isOwner ?? (match?.ownerId && match.ownerId === user.id));
  const active = state?.status === 'ACTIVE';
  const finished = (state?.status ?? match?.status) === 'FINISHED';
  const expired = isExpiredStatus(state?.status ?? match?.status);
  const canEdit = Boolean(isOwner && state?.status === 'WAITING' && !state.countdownStarted);
  const canStart = Boolean(isOwner && opponent && opponent.ready && state?.status === 'WAITING' && !state.countdownStarted);
  const passage = state?.passage ?? match?.passage ?? '';
  const mode = (state?.mode ?? match?.mode ?? 'words') as DuelMode;
  const modeParams = state?.modeParams ?? match?.modeParams ?? { count: 25 };
  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
  const duelResults = results.length > 0 ? results : match?.results ?? [];
  const winnerId = winner ?? match?.winner ?? null;
  const winnerName = winnerId
    ? state?.players.find((p) => p.id === winnerId)?.displayName
      ?? match?.players.find((p) => p.id === winnerId)?.displayName
    : null;

  return (
    <div className={styles.page}>
      <AppNav current="duel" />

      <section className={styles.roomHead}>
        <div>
          <div className={styles.eyebrow}>room {roomCode.toUpperCase()}</div>
          <h1 className={styles.title}>{expired ? 'Duel expired.' : 'Duel room.'}</h1>
          <p className={styles.sub}>
            {expired
              ? 'This room is no longer available. Create a new duel to race again.'
              : opponent
              ? isOwner
                ? 'Set the mode, wait for opponent readiness, then start the race.'
                : 'Review the mode, switch ready, and wait for the creator to start.'
              : 'Share this link with your opponent. You can edit the mode while you wait.'}
          </p>
        </div>
        <div className={styles.roomActions}>
          <div className={styles.roomActionButtons}>
            <button className={styles.copyBtn} type="button" onClick={copyLink}>
              {copied ? 'Copied' : 'Copy link'}
            </button>
            {isOwner && !expired && !finished && (
              <button
                className={styles.deleteBtn}
                type="button"
                onClick={expireDuel}
                disabled={expiring}
                data-loading={expiring ? 'true' : undefined}
                aria-busy={expiring || undefined}
              >
                {expiring ? 'Deleting...' : 'Delete room'}
              </button>
            )}
          </div>
          <div className={styles.shareText}>{shareUrl}</div>
        </div>
      </section>

      {error && <div className={styles.error}>{error}</div>}
      {notice && <div className={styles.notice}>{notice}</div>}

      {loading ? (
        <Panel className={styles.loadingPanel}>Loading duel...</Panel>
      ) : expired ? (
        <Panel className={styles.expiredPanel}>
          <div>
            <div className={styles.eyebrow}>expired</div>
            <h2 className={styles.expiredTitle}>Duel expired</h2>
            <p className={styles.expiredCopy}>
              {notice ?? 'This duel room was closed or sat inactive for 20 minutes.'}
            </p>
          </div>
          <div className={styles.expiredActions}>
            <Button variant="primary" onClick={() => navigate('/duel')}>Create new duel</Button>
            <Button onClick={() => navigate('/dashboard')}>Back to dashboard</Button>
          </div>
        </Panel>
      ) : (
        <>
          <section className={styles.controlGrid}>
            <Panel className={styles.setupPanel}>
              <div className={styles.panelTopline}>
                <span>track</span>
                <span>{isOwner ? 'creator controls' : 'locked to creator'}</span>
              </div>
              <ModeConfigurator
                mode={mode}
                modeParams={modeParams}
                editable={canEdit}
                onChange={updateRoomOptions}
              />
            </Panel>

            <Panel className={styles.startPanel}>
              <div className={styles.playerRows}>
                <PlayerRow
                  label={isOwner ? 'creator' : 'you'}
                  name={self?.displayName ?? matchSelf?.displayName ?? user.displayName}
                  state={self?.state ?? (finished ? 'finished' : 'waiting')}
                  progress={self?.progress ?? (finished ? 100 : selfProgress.progress)}
                />
                <PlayerRow
                  label={isOwner ? 'opponent' : 'creator'}
                  name={opponent?.displayName ?? matchOpponent?.displayName ?? 'Waiting...'}
                  state={opponent?.state ?? (finished && matchOpponent ? 'finished' : 'waiting')}
                  progress={opponent?.progress ?? (finished && matchOpponent ? 100 : opponentProgress.progress)}
                  opponent
                />
              </div>

              {!active && !finished && (
                <div className={styles.startActions}>
                  {countdown ? (
                    <div className={styles.countdown}>{countdown}</div>
                  ) : isOwner ? (
                    <Button variant="primary" onClick={startDuel} disabled={!canStart}>
                      {!opponent ? 'Waiting for opponent' : opponent.ready ? 'Start duel' : 'Opponent not ready'}
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      onClick={() => setReady(!self?.ready)}
                      disabled={!state || state.countdownStarted}
                    >
                      {self?.ready ? 'Ready' : 'Switch to ready'}
                    </Button>
                  )}
                </div>
              )}

              {finished && (
                <div className={styles.startActions}>
                  <div>
                    <div className={styles.resultTitle}>{winnerName ? `${winnerName} wins` : 'Draw'}</div>
                    <div className={styles.resultSub}>Results saved to history.</div>
                  </div>
                  <Button variant="primary" onClick={createNewRoom} loading={creatingNewRoom}>
                    {creatingNewRoom ? 'Creating...' : 'New room'}
                  </Button>
                </div>
              )}
            </Panel>
          </section>

          <StatsStrip
            self={selfProgress}
            opponent={opponentProgress}
            opponentState={opponent?.state ?? (finished && matchOpponent ? 'finished' : matchOpponent ? 'waiting' : 'away')}
            elapsedSec={elapsedSec}
            finished={finished}
            result={duelResults.find((r) => r.userId === (self?.id ?? matchSelf?.id)) ?? null}
          />

          <section className={styles.surfaceShell}>
            {!active && !finished && (
              <div className={styles.surfaceLock}>
                {countdown
                  ? 'Race starting'
                  : isOwner
                    ? opponent?.ready
                      ? 'Start when ready'
                      : 'Waiting for opponent ready'
                    : self?.ready
                      ? 'Ready. Waiting for creator'
                      : 'Switch ready when you are set'}
              </div>
            )}
            <TypingSurface
              key={`${state?.startedAt ?? 'waiting'}-${passage}`}
              passage={passage}
              resetKey={`${state?.startedAt ?? 'waiting'}-${passage}`}
              disabled={!active || finished}
              allowRestart={false}
              onKey={sendKey}
              onFinish={finishSelf}
              opponentCursorIndex={opponent ? opponentProgress.cursorIndex : null}
              showOpponentTrail
            />
            <div className={styles.duelLegend}>
              <span><span className={`${styles.swatch} ${styles.swatchYou}`} /> you</span>
              <span><span className={`${styles.swatch} ${styles.swatchOpp}`} /> opponent</span>
            </div>
          </section>
        </>
      )}

      <ThemeWidget position="bottom-right" isLoggedIn />
    </div>
  );
}
