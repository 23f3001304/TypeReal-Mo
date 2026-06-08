import type { Socket } from 'socket.io';
import { prisma } from '../../lib/db.js';
import {
  expireMatchById,
  isMatchIdleExpired,
} from '../../lib/matches.js';
import type { MatchRuntime } from './types.js';

const runtimes = new Map<string, MatchRuntime>();

export async function joinMatch(socket: Socket, roomCode: string) {
  const user = socket.data.user as {
    id: string;
    displayName: string;
    avatarUrl: string | null;
  };
  const normalisedCode = roomCode.trim().toUpperCase();
  const found = await (prisma as any).match.findUnique({
    where: { roomCode: normalisedCode },
    include: { playerA: true, playerB: true },
  });

  if (!found) throw new Error('Match not found');
  let match = found;

  if (isMatchIdleExpired(match)) {
    await expireMatchById(match.id);
    match = await (prisma as any).match.findUnique({
      where: { roomCode: normalisedCode },
      include: { playerA: true, playerB: true },
    });
    if (!match) throw new Error('Match not found');
  }

  if (match.status === 'EXPIRED' || match.status === 'ABANDONED') {
    throw new Error('Duel expired');
  }

  const isPlayerA = match.playerAId === user.id;
  const isPlayerB = match.playerBId === user.id;
  if (!isPlayerA && !isPlayerB) {
    if (match.playerBId) throw new Error('Match room is already full');
    if (match.status !== 'WAITING') throw new Error('Match has already started');
    match = await (prisma as any).match.update({
      where: { id: match.id },
      data: { playerBId: user.id },
      include: { playerA: true, playerB: true },
    });
  }

  const runtime = runtimeFor(match);
  const player = runtime.players.get(user.id);
  if (!player) throw new Error('You are not in this match');

  player.sockets.add(socket.id);
  socket.data.matchId = runtime.matchId;
  await socket.join(runtime.roomName);
  return runtime;
}

export function getSocketRuntime(socket: Socket) {
  const matchId = socket.data.matchId as string | undefined;
  return matchId ? runtimes.get(matchId) : null;
}

function runtimeFor(match: {
  id: string;
  roomCode: string;
  passage: string;
  mode: string;
  modeParams: string;
  status: string;
  startedAt: Date | null;
  playerAId: string;
  createdAt: Date;
  updatedAt: Date;
  playerA: { id: string; displayName: string; avatarUrl: string | null };
  playerB: { id: string; displayName: string; avatarUrl: string | null } | null;
}) {
  let runtime = runtimes.get(match.id);
  if (!runtime) {
    let modeParams: Record<string, unknown> = {};
    try { modeParams = JSON.parse(match.modeParams) as Record<string, unknown>; } catch { /* ignore */ }
    const lastActivityAt = match.updatedAt.getTime() || match.createdAt.getTime();

    runtime = {
      matchId: match.id,
      roomCode: match.roomCode,
      roomName: `match:${match.id}`,
      ownerId: match.playerAId,
      passage: match.passage,
      mode: match.mode,
      modeParams,
      status: match.status,
      startedAt: match.startedAt?.getTime() ?? null,
      countdownStarted: false,
      lastActivityAt,
      lastPersistedActivityAt: lastActivityAt,
      idleTimer: null,
      players: new Map(),
    };
    runtimes.set(match.id, runtime);
  } else {
    syncRuntimeFromMatch(runtime, match);
  }

  ensurePlayer(runtime, match.playerA);
  if (match.playerB) ensurePlayer(runtime, match.playerB);
  return runtime;
}

function syncRuntimeFromMatch(
  runtime: MatchRuntime,
  match: {
    passage: string;
    mode: string;
    modeParams: string;
    status: string;
    startedAt: Date | null;
    playerAId: string;
    updatedAt: Date;
  },
) {
  const previousStatus = runtime.status;
  const keepLiveStatus =
    (previousStatus === 'ACTIVE' || previousStatus === 'FINISHED') &&
    (match.status === 'INVITED' || match.status === 'WAITING');

  runtime.ownerId = match.playerAId;
  runtime.status = keepLiveStatus ? previousStatus : match.status;
  runtime.startedAt = keepLiveStatus
    ? runtime.startedAt
    : match.startedAt?.getTime() ?? null;
  runtime.lastActivityAt = Math.max(runtime.lastActivityAt, match.updatedAt.getTime());
  runtime.lastPersistedActivityAt = Math.max(runtime.lastPersistedActivityAt, match.updatedAt.getTime());

  if (previousStatus === 'ACTIVE' || previousStatus === 'FINISHED') return;

  let modeParams: Record<string, unknown> = {};
  try { modeParams = JSON.parse(match.modeParams) as Record<string, unknown>; } catch { /* ignore */ }

  const passageChanged = runtime.passage !== match.passage;
  runtime.mode = match.mode;
  runtime.modeParams = modeParams;
  runtime.passage = match.passage;

  if (passageChanged) resetRuntimePlayers(runtime);
}

function resetRuntimePlayers(runtime: MatchRuntime) {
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

function ensurePlayer(
  runtime: MatchRuntime,
  user: { id: string; displayName: string; avatarUrl: string | null },
) {
  if (runtime.players.has(user.id)) return;
  runtime.players.set(user.id, {
    userId: user.id,
    displayName: user.displayName,
    avatarUrl: null,
    ready: false,
    cursorIndex: 0,
    errorCount: 0,
    correctCount: 0,
    typedCount: 0,
    keystrokes: [],
    charStates: Array.from({ length: runtime.passage.length }, () => 'untyped'),
    sockets: new Set(),
    finished: false,
    finishedAt: null,
    result: null,
  });
}
