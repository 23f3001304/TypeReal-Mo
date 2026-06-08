import {
  MATCH_IDLE_EXPIRE_MS,
  canExpireMatchStatus,
  expireMatchById,
  touchMatchActivity,
} from '../../lib/matches.js';
import type {
  MatchExpireReason,
  MatchNamespace,
  MatchRuntime,
  PlayerResult,
  PlayerRuntime,
} from './types.js';

export function progressPayload(runtime: MatchRuntime, player: PlayerRuntime) {
  return {
    userId: player.userId,
    cursorIndex: player.cursorIndex,
    errorCount: player.errorCount,
    wpm: progressWpm(runtime, player),
    rawWpm: progressRawWpm(runtime, player),
    accuracy: progressAccuracy(player),
    progress: runtime.passage.length > 0
      ? Math.round((player.cursorIndex / runtime.passage.length) * 100)
      : 0,
    state: playerState(runtime, player),
  };
}

export function resultFor(runtime: MatchRuntime, player: PlayerRuntime): PlayerResult {
  const elapsedMs = Math.max(1, (player.finishedAt ?? Date.now()) - (runtime.startedAt ?? Date.now()));
  const minutes = Math.max(elapsedMs / 1000, 1) / 60;
  const accuracy = player.typedCount > 0
    ? (player.correctCount / player.typedCount) * 100
    : 100;

  return {
    userId: player.userId,
    wpm: Math.round((player.correctCount / 5) / minutes),
    rawWpm: Math.round((player.typedCount / 5) / minutes),
    accuracy,
    errors: player.errorCount,
    time: elapsedMs / 1000,
    valid: true,
  };
}

export function resetPlayers(runtime: MatchRuntime) {
  for (const player of runtime.players.values()) {
    player.ready = false;
    player.cursorIndex = 0;
    player.errorCount = 0;
    player.correctCount = 0;
    player.typedCount = 0;
    player.keystrokes = [];
    player.charStates = Array.from({ length: runtime.passage.length }, () => 'untyped');
    player.finished = false;
    player.finishedAt = null;
    player.result = null;
  }
}

export async function emitState(
  nsp: MatchNamespace,
  runtime: MatchRuntime,
) {
  const sockets = await nsp.in(runtime.roomName).fetchSockets();
  for (const target of sockets) {
    target.emit('match:state', snapshot(runtime, target.data.user?.id));
  }
}

export function markMatchActivity(
  nsp: MatchNamespace,
  runtime: MatchRuntime,
  options: { persist?: boolean } = {},
) {
  if (!canExpireMatchStatus(runtime.status)) return;

  const now = Date.now();
  runtime.lastActivityAt = now;
  scheduleIdleExpiration(nsp, runtime);

  if (!options.persist && now - runtime.lastPersistedActivityAt < 60_000) return;
  runtime.lastPersistedActivityAt = now;
  void touchMatchActivity(runtime.matchId);
}

export function clearIdleTimer(runtime: MatchRuntime) {
  if (!runtime.idleTimer) return;
  clearTimeout(runtime.idleTimer);
  runtime.idleTimer = null;
}

export async function expireRuntime(
  nsp: MatchNamespace,
  runtime: MatchRuntime,
  reason: MatchExpireReason,
) {
  if (!canExpireMatchStatus(runtime.status)) return;

  runtime.status = 'EXPIRED';
  runtime.countdownStarted = false;
  clearIdleTimer(runtime);
  await expireMatchById(runtime.matchId).catch(() => undefined);
  nsp.to(runtime.roomName).emit('match:expired', { reason });
  await emitState(nsp, runtime);
}

export function results(runtime: MatchRuntime) {
  return [...runtime.players.values()]
    .map((player) => player.result)
    .filter((result): result is PlayerResult => Boolean(result));
}

export function winner(runtime: MatchRuntime) {
  const finished = results(runtime).filter((result) => result.valid);
  if (finished.length !== 2) return finished[0]?.userId ?? null;
  const a = finished[0]!;
  const b = finished[1]!;
  if (a.wpm === b.wpm) return null;
  return a.wpm > b.wpm ? a.userId : b.userId;
}

function snapshot(runtime: MatchRuntime, viewerId?: string) {
  return {
    id: runtime.matchId,
    roomCode: runtime.roomCode,
    ownerId: runtime.ownerId,
    isOwner: viewerId === runtime.ownerId,
    passage: runtime.passage,
    mode: runtime.mode,
    modeParams: runtime.modeParams,
    status: runtime.status,
    startedAt: runtime.startedAt ? new Date(runtime.startedAt).toISOString() : null,
    countdownStarted: runtime.countdownStarted,
    youId: viewerId ?? null,
    players: [...runtime.players.values()].map((player) => ({
      id: player.userId,
      displayName: player.displayName,
      avatarUrl: null,
      ready: player.ready,
      connected: player.sockets.size > 0,
      state: playerState(runtime, player),
      cursorIndex: player.cursorIndex,
      errorCount: player.errorCount,
      wpm: progressWpm(runtime, player),
      rawWpm: progressRawWpm(runtime, player),
      accuracy: progressAccuracy(player),
      progress: runtime.passage.length > 0
        ? Math.round((player.cursorIndex / runtime.passage.length) * 100)
        : 0,
      finished: player.finished,
      result: player.result,
      isYou: player.userId === viewerId,
    })),
  };
}

function scheduleIdleExpiration(
  nsp: MatchNamespace,
  runtime: MatchRuntime,
) {
  clearIdleTimer(runtime);
  if (!canExpireMatchStatus(runtime.status)) return;

  const delayMs = Math.max(1, runtime.lastActivityAt + MATCH_IDLE_EXPIRE_MS - Date.now());
  runtime.idleTimer = setTimeout(() => {
    if (!canExpireMatchStatus(runtime.status)) return;
    if (Date.now() - runtime.lastActivityAt < MATCH_IDLE_EXPIRE_MS) {
      scheduleIdleExpiration(nsp, runtime);
      return;
    }
    void expireRuntime(nsp, runtime, 'idle');
  }, delayMs);
}

function progressWpm(runtime: MatchRuntime, player: PlayerRuntime) {
  if (!runtime.startedAt) return 0;
  const elapsedSec = Math.max((Date.now() - runtime.startedAt) / 1000, 1);
  return Math.round((player.correctCount / 5) / (elapsedSec / 60));
}

function progressRawWpm(runtime: MatchRuntime, player: PlayerRuntime) {
  if (!runtime.startedAt) return 0;
  const elapsedSec = Math.max((Date.now() - runtime.startedAt) / 1000, 1);
  return Math.round((player.typedCount / 5) / (elapsedSec / 60));
}

function progressAccuracy(player: PlayerRuntime) {
  return player.typedCount > 0
    ? (player.correctCount / player.typedCount) * 100
    : 100;
}

function playerState(runtime: MatchRuntime, player: PlayerRuntime) {
  if (player.finished) return 'finished';
  if (runtime.status === 'ACTIVE') return 'typing';
  if (player.sockets.size === 0) return 'away';
  if (player.ready) return 'ready';
  return 'waiting';
}
