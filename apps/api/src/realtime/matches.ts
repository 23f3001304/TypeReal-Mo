import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { webOrigin } from '../env.js';
import { lucia } from '../lib/auth.js';
import { prisma } from '../lib/db.js';
import {
  canExpireMatchStatus,
  isTerminalMatchStatus,
} from '../lib/matches.js';
import {
  buildMatchPassage,
  createSeed,
  normaliseMatchOptions,
} from '../lib/passages.js';
import { parseCookies, windowlessTimeout } from './matches/auth.js';
import {
  applyKeystroke,
  finishPlayer,
  runCountdown,
} from './matches/race.js';
import {
  getSocketRuntime,
  joinMatch,
} from './matches/runtime.js';
import {
  joinSchema,
  keyPayloadSchema,
  optionsSchema,
  readySchema,
} from './matches/schemas.js';
import {
  clearIdleTimer,
  emitState,
  expireRuntime,
  markMatchActivity,
  progressPayload,
  resetPlayers,
  results,
} from './matches/state.js';
import type { MatchExpireAck } from './matches/types.js';

export function setupMatchRealtime(server: HttpServer) {
  const io = new Server(server, {
    cors: {
      origin: webOrigin,
      credentials: true,
    },
  });

  const nsp = io.of('/match');

  nsp.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers.cookie ?? '');
      const sessionId = cookies[lucia.sessionCookieName];
      if (!sessionId) return next(new Error('Sign in required'));

      const { user, session } = await lucia.validateSession(sessionId);
      if (!session || !user) return next(new Error('Sign in required'));

      socket.data.user = user;
      return next();
    } catch {
      return next(new Error('Sign in required'));
    }
  });

  nsp.on('connection', (socket) => {
    socket.on('match:join', async (payload) => {
      const parsed = joinSchema.safeParse(payload);
      if (!parsed.success) {
        socket.emit('match:error', { error: 'Invalid room code' });
        return;
      }

      try {
        const runtime = await joinMatch(socket, parsed.data.roomCode);
        markMatchActivity(nsp, runtime, { persist: true });
        await emitState(nsp, runtime);
      } catch (err) {
        socket.emit('match:error', {
          error: err instanceof Error ? err.message : 'Could not join match',
        });
      }
    });

    socket.on('match:ready', async (payload) => {
      const runtime = getSocketRuntime(socket);
      if (!runtime) return;
      if (runtime.status !== 'WAITING' || runtime.countdownStarted) return;
      const player = runtime.players.get(socket.data.user.id);
      if (!player) return;

      const parsed = readySchema.safeParse(payload);
      player.ready = parsed.success ? parsed.data?.ready ?? true : true;
      markMatchActivity(nsp, runtime, { persist: true });
      await emitState(nsp, runtime);
    });

    socket.on('match:set_ready', async (payload) => {
      const runtime = getSocketRuntime(socket);
      if (!runtime) return;
      if (runtime.status !== 'WAITING' || runtime.countdownStarted) return;
      const player = runtime.players.get(socket.data.user.id);
      if (!player) return;

      const parsed = readySchema.safeParse(payload);
      if (!parsed.success) return;
      player.ready = parsed.data?.ready ?? true;
      markMatchActivity(nsp, runtime, { persist: true });
      await emitState(nsp, runtime);
    });

    socket.on('match:update_options', async (payload) => {
      const runtime = getSocketRuntime(socket);
      if (!runtime) return;
      if (socket.data.user.id !== runtime.ownerId) {
        socket.emit('match:error', { error: 'Only the room creator can edit duel modes.' });
        return;
      }
      if (runtime.status !== 'WAITING' || runtime.countdownStarted) {
        socket.emit('match:error', { error: 'Duel settings are locked after the start.' });
        return;
      }

      const parsed = optionsSchema.safeParse(payload);
      if (!parsed.success) {
        socket.emit('match:error', { error: 'Invalid duel mode options.' });
        return;
      }

      const options = normaliseMatchOptions(parsed.data.mode, parsed.data.modeParams);
      const seed = createSeed();
      const passage = buildMatchPassage(options.mode, options.modeParams, seed);

      await (prisma as any).match.update({
        where: { id: runtime.matchId },
        data: {
          mode: options.mode,
          modeParams: JSON.stringify(options.modeParams),
          passage,
          seed,
        },
      });

      runtime.mode = options.mode;
      runtime.modeParams = options.modeParams;
      runtime.passage = passage;
      resetPlayers(runtime);
      markMatchActivity(nsp, runtime, { persist: true });
      await emitState(nsp, runtime);
    });

    socket.on('match:start', async () => {
      const runtime = getSocketRuntime(socket);
      if (!runtime) return;
      if (socket.data.user.id !== runtime.ownerId) {
        socket.emit('match:error', { error: 'Only the room creator can start the duel.' });
        return;
      }
      const players = [...runtime.players.values()];
      const opponent = players.find((player) => player.userId !== runtime.ownerId);
      if (runtime.status !== 'WAITING') return;
      if (players.length !== 2 || !opponent) {
        socket.emit('match:error', { error: 'Wait for an opponent before starting.' });
        return;
      }
      if (!opponent.ready) {
        socket.emit('match:error', { error: 'Opponent must be ready before you can start.' });
        return;
      }
      if (runtime.countdownStarted) return;

      runtime.countdownStarted = true;
      markMatchActivity(nsp, runtime, { persist: true });
      await emitState(nsp, runtime);
      void runCountdown(nsp, runtime);
    });

    socket.on('match:keystroke', async (payload) => {
      const runtime = getSocketRuntime(socket);
      if (!runtime || runtime.status !== 'ACTIVE' || !runtime.startedAt) return;

      const player = runtime.players.get(socket.data.user.id);
      if (!player || player.finished) return;

      const parsed = keyPayloadSchema.safeParse(payload);
      if (!parsed.success) return;

      const events = 'events' in parsed.data ? parsed.data.events : [parsed.data];
      for (const event of events) applyKeystroke(runtime, player, event.k);
      markMatchActivity(nsp, runtime);

      const progress = progressPayload(runtime, player);
      socket.emit('match:progress', progress);
      socket.to(runtime.roomName).emit('match:opponent_progress', progress);

      if (player.cursorIndex >= runtime.passage.length) {
        await finishPlayer(nsp, runtime, player);
      }
    });

    socket.on('match:finish', async () => {
      const runtime = getSocketRuntime(socket);
      if (!runtime || runtime.status !== 'ACTIVE') return;
      const player = runtime.players.get(socket.data.user.id);
      if (!player || player.finished) return;
      markMatchActivity(nsp, runtime, { persist: true });
      await finishPlayer(nsp, runtime, player);
    });

    socket.on('match:expire', async (_payload, ack?: MatchExpireAck) => {
      const runtime = getSocketRuntime(socket);
      if (!runtime) {
        ack?.({ ok: false, error: 'Duel room is not connected.' });
        return;
      }
      if (socket.data.user.id !== runtime.ownerId) {
        const error = 'Only the room creator can delete this duel.';
        socket.emit('match:error', { error });
        ack?.({ ok: false, error });
        return;
      }
      if (!canExpireMatchStatus(runtime.status)) {
        ack?.({ ok: true });
        return;
      }

      await expireRuntime(nsp, runtime, 'creator');
      ack?.({ ok: true });
    });

    socket.on('match:abandon', async () => {
      const runtime = getSocketRuntime(socket);
      if (!runtime || isTerminalMatchStatus(runtime.status)) return;
      runtime.status = 'ABANDONED';
      clearIdleTimer(runtime);
      await (prisma as any).match.update({
        where: { id: runtime.matchId },
        data: { status: 'ABANDONED', finishedAt: new Date() },
      }).catch(() => undefined);
      nsp.to(runtime.roomName).emit('match:end', {
        winner: null,
        results: results(runtime),
        flaggedPlayers: [],
      });
    });

    socket.on('disconnect', () => {
      const runtime = getSocketRuntime(socket);
      if (!runtime) return;
      const player = runtime.players.get(socket.data.user.id);
      player?.sockets.delete(socket.id);

      windowlessTimeout(() => {
        if (!player || player.sockets.size > 0 || isTerminalMatchStatus(runtime.status)) return;
        nsp.to(runtime.roomName).emit('match:opponent_left', {});
        void emitState(nsp, runtime);
      }, 10_000);
    });
  });

  return io;
}
