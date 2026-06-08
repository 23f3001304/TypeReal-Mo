import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { validateRequest } from '../lib/auth.js';
import { sendCachedJson } from '../lib/http-cache.js';
import {
  buildMatchPassage,
  createRoomCode,
  createSeed,
  normaliseMatchOptions,
} from '../lib/passages.js';
import {
  expireMatchById,
  isMatchIdleExpired,
} from '../lib/matches.js';

const createMatchSchema = z.object({
  mode: z.unknown().optional(),
  modeParams: z.unknown().optional(),
});

type MatchWithPlayers = Awaited<ReturnType<typeof getMatchByRoomCode>>;

function serialiseMatch(match: NonNullable<MatchWithPlayers>, viewerId?: string) {
  let modeParams: Record<string, unknown> = {};
  try { modeParams = JSON.parse(match.modeParams) as Record<string, unknown>; } catch { /* ignore */ }
  const results = serialiseDuelResults(match);
  const winner = duelWinner(results);

  const players = [
    {
      slot: 'A' as const,
      id: match.playerA.id,
      displayName: match.playerA.displayName,
      avatarUrl: null,
      isYou: match.playerA.id === viewerId,
    },
    match.playerB ? {
      slot: 'B' as const,
      id: match.playerB.id,
      displayName: match.playerB.displayName,
      avatarUrl: null,
      isYou: match.playerB.id === viewerId,
    } : null,
  ].filter(Boolean);

  return {
    id: match.id,
    roomCode: match.roomCode,
    ownerId: match.playerAId,
    mode: match.mode,
    modeParams,
    passage: match.passage,
    status: match.status,
    startedAt: match.startedAt?.toISOString() ?? null,
    finishedAt: match.finishedAt?.toISOString() ?? null,
    createdAt: match.createdAt.toISOString(),
    players,
    results,
    winner,
  };
}

function serialiseDuelResults(match: NonNullable<MatchWithPlayers>) {
  const playerIds = new Set([match.playerAId, match.playerBId].filter(Boolean));
  return (match.tests ?? [])
    .filter((test: any) => test.userId && playerIds.has(test.userId))
    .map((test: any) => ({
      userId: test.userId,
      wpm: test.wpm,
      rawWpm: test.rawWpm,
      accuracy: test.accuracy,
      errors: test.errors,
      time: test.duration,
      valid: true,
    }));
}

function duelWinner(results: Array<{ userId: string; time: number; valid: boolean }>) {
  const valid = results.filter((result) => result.valid);
  if (valid.length !== 2) return valid[0]?.userId ?? null;
  const a = valid[0]!;
  const b = valid[1]!;
  if (a.time === b.time) return null;
  return a.time < b.time ? a.userId : b.userId;
}

async function getMatchByRoomCode(roomCode: string) {
  return (prisma as any).match.findUnique({
    where: { roomCode },
    include: {
      playerA: true,
      playerB: true,
      tests: true,
    },
  });
}

async function requireUser(req: FastifyRequest, reply: FastifyReply) {
  const { user } = await validateRequest(req, reply);
  if (!user) {
    reply.code(401).send({ error: 'Sign in required' });
    return null;
  }
  return user;
}

export async function matchesRoutes(app: FastifyInstance) {
  app.post('/', {
    config: { rateLimit: { max: 20, timeWindow: '1 hour' } },
  }, async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const parsed = createMatchSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid match options', issues: parsed.error.flatten() });
    }

    const options = normaliseMatchOptions(parsed.data.mode, parsed.data.modeParams);
    const seed = createSeed();
    const passage = buildMatchPassage(options.mode, options.modeParams, seed);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const roomCode = createRoomCode();
      try {
        const match = await (prisma as any).match.create({
          data: {
            roomCode,
            playerAId: user.id,
            mode: options.mode,
            modeParams: JSON.stringify(options.modeParams),
            passage,
            seed,
          },
          include: {
            playerA: true,
            playerB: true,
            tests: true,
          },
        });
        return reply.code(201).send({ match: serialiseMatch(match, user.id) });
      } catch {
        // Tiny chance of a room-code collision. Try again with a fresh code.
      }
    }

    return reply.code(500).send({ error: 'Could not create match room' });
  });

  app.get('/:roomCode', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const { roomCode } = req.params as { roomCode: string };
    const normalisedCode = roomCode.trim().toUpperCase();
    let match = await getMatchByRoomCode(normalisedCode);

    if (!match) return reply.code(404).send({ error: 'Match not found' });

    if (isMatchIdleExpired(match)) {
      await expireMatchById(match.id);
      match = await getMatchByRoomCode(normalisedCode);
      if (!match) return reply.code(404).send({ error: 'Match not found' });
    }

    const isPlayerA = match.playerAId === user.id;
    const isPlayerB = match.playerBId === user.id;

    if (match.status === 'EXPIRED' || match.status === 'ABANDONED') {
      return sendCachedJson(
        req,
        reply,
        { match: serialiseMatch(match, user.id) },
        { vary: 'Cookie' },
      );
    }

    if (!isPlayerA && !isPlayerB) {
      if (match.playerBId) {
        return reply.code(409).send({ error: 'Match room is already full' });
      }
      if (match.status !== 'WAITING') {
        return reply.code(409).send({ error: 'Match has already started' });
      }

      match = await (prisma as any).match.update({
        where: { id: match.id },
        data: { playerBId: user.id },
        include: {
          playerA: true,
          playerB: true,
          tests: true,
        },
      });
    }

    return sendCachedJson(
      req,
      reply,
      { match: serialiseMatch(match, user.id) },
      { vary: 'Cookie' },
    );
  });

  app.delete('/:roomCode', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const { roomCode } = req.params as { roomCode: string };
    const normalisedCode = roomCode.trim().toUpperCase();
    let match = await getMatchByRoomCode(normalisedCode);

    if (!match) return reply.code(404).send({ error: 'Match not found' });
    if (match.playerAId !== user.id) {
      return reply.code(403).send({ error: 'Only the room creator can delete this duel.' });
    }

    await expireMatchById(match.id);
    match = await getMatchByRoomCode(normalisedCode);
    if (!match) return reply.code(404).send({ error: 'Match not found' });

    return reply.send({ match: serialiseMatch(match, user.id) });
  });
}
