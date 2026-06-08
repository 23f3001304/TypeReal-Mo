import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { validateRequest } from '../lib/auth.js';
import { areFriends } from '../lib/friends.js';
import { createNotification } from '../lib/notifications.js';
import {
  buildMatchPassage,
  createRoomCode,
  createSeed,
  normaliseMatchOptions,
} from '../lib/passages.js';

async function requireUser(req: FastifyRequest, reply: FastifyReply) {
  const { user } = await validateRequest(req, reply);
  if (!user) {
    reply.code(401).send({ error: 'Sign in required' });
    return null;
  }
  return user;
}

const createInviteSchema = z.object({
  friendId:   z.string().min(1),
  mode:       z.unknown().optional(),
  modeParams: z.unknown().optional(),
});

const INVITE_TTL_MS = 2 * 60 * 1000; // 2 minutes

function serialiseInvite(row: any) {
  return {
    id:         row.id,
    fromId:     row.fromId,
    toId:       row.toId,
    matchId:    row.matchId,
    status:     row.status,
    expiresAt:  row.expiresAt.toISOString(),
    createdAt:  row.createdAt.toISOString(),
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    from: row.from ? {
      id: row.from.id,
      displayName: row.from.displayName,
      avatarUrl:   row.from.avatarUrl,
    } : undefined,
    to: row.to ? {
      id: row.to.id,
      displayName: row.to.displayName,
      avatarUrl:   row.to.avatarUrl,
    } : undefined,
    match: row.match ? {
      id:       row.match.id,
      roomCode: row.match.roomCode,
      mode:     row.match.mode,
      status:   row.match.status,
    } : undefined,
  };
}

function isExpired(row: any) {
  return row.expiresAt instanceof Date
    ? row.expiresAt.getTime() <= Date.now()
    : new Date(row.expiresAt).getTime() <= Date.now();
}

async function markDuelInviteNotificationResolved(userId: string, inviteId: string) {
  try {
    await (prisma as any).notification.updateMany({
      where: {
        userId,
        kind: 'duel_invite',
        readAt: null,
        payload: { contains: inviteId },
      },
      data: { readAt: new Date() },
    });
  } catch {
    // The invite state changed successfully; notification cleanup is cosmetic.
  }
}

export async function duelInvitesRoutes(app: FastifyInstance) {
  // ----- Send a duel invite to a friend ---------------------------------
  app.post('/', {
    config: { rateLimit: { max: 30, timeWindow: '1 hour' } },
  }, async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const parsed = createInviteSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid invite', issues: parsed.error.flatten() });
    }

    const { friendId } = parsed.data;
    if (friendId === user.id) {
      return reply.code(400).send({ error: 'You cannot invite yourself' });
    }
    if (!(await areFriends(user.id, friendId))) {
      return reply.code(403).send({ error: 'You can only invite friends' });
    }

    const existing = await (prisma as any).duelInvite.findFirst({
      where: { fromId: user.id, toId: friendId, status: 'PENDING' },
    });
    if (existing && !isExpired(existing)) {
      return reply.code(409).send({ error: 'You already have a pending invite to this friend' });
    }

    const options = normaliseMatchOptions(parsed.data.mode, parsed.data.modeParams);
    const seed    = createSeed();
    const passage = buildMatchPassage(options.mode, options.modeParams, seed);

    let match: any = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const roomCode = createRoomCode();
      try {
        match = await (prisma as any).match.create({
          data: {
            roomCode,
            playerAId: user.id,
            mode: options.mode,
            modeParams: JSON.stringify(options.modeParams),
            passage,
            seed,
            status: 'INVITED',
          },
        });
        break;
      } catch {
        /* collision; retry */
      }
    }
    if (!match) return reply.code(500).send({ error: 'Could not create duel room' });

    const expiresAt = new Date(Date.now() + INVITE_TTL_MS);
    const row = await (prisma as any).duelInvite.create({
      data: {
        fromId:  user.id,
        toId:    friendId,
        matchId: match.id,
        expiresAt,
      },
      include: {
        from:  { select: { id: true, displayName: true, avatarUrl: true } },
        to:    { select: { id: true, displayName: true, avatarUrl: true } },
        match: { select: { id: true, roomCode: true, mode: true, status: true } },
      },
    });

    await createNotification({
      userId: friendId,
      kind:   'duel_invite',
      payload: {
        inviteId: row.id,
        from:     { id: user.id, displayName: user.displayName, avatarUrl: user.avatarUrl },
        mode:     options.mode,
        roomCode: match.roomCode,
        expiresAt: expiresAt.toISOString(),
      },
    });

    return reply.code(201).send({ invite: serialiseInvite(row) });
  });

  // ----- List my pending invites (both directions) ----------------------
  app.get('/', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const [incoming, outgoing] = await Promise.all([
      (prisma as any).duelInvite.findMany({
        where: { toId: user.id, status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
        include: {
          from:  { select: { id: true, displayName: true, avatarUrl: true } },
          match: { select: { id: true, roomCode: true, mode: true, status: true } },
        },
      }),
      (prisma as any).duelInvite.findMany({
        where: { fromId: user.id, status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
        include: {
          to:    { select: { id: true, displayName: true, avatarUrl: true } },
          match: { select: { id: true, roomCode: true, mode: true, status: true } },
        },
      }),
    ]);

    return reply.send({
      incoming: incoming.map(serialiseInvite),
      outgoing: outgoing.map(serialiseInvite),
    });
  });

  // ----- Accept (recipient) ---------------------------------------------
  app.post('/:inviteId/accept', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const { inviteId } = req.params as { inviteId: string };
    const row = await (prisma as any).duelInvite.findUnique({
      where: { id: inviteId },
      include: { match: true },
    });
    if (!row || row.toId !== user.id) return reply.code(404).send({ error: 'Invite not found' });
    if (row.status !== 'PENDING')     return reply.code(409).send({ error: 'Invite is no longer pending' });
    if (isExpired(row)) {
      await (prisma as any).duelInvite.update({
        where: { id: inviteId },
        data:  { status: 'EXPIRED', resolvedAt: new Date() },
      });
      return reply.code(410).send({ error: 'Invite expired' });
    }

    const [updated] = await Promise.all([
      (prisma as any).duelInvite.update({
        where: { id: inviteId },
        data:  { status: 'ACCEPTED', resolvedAt: new Date() },
        include: {
          from:  { select: { id: true, displayName: true, avatarUrl: true } },
          to:    { select: { id: true, displayName: true, avatarUrl: true } },
          match: { select: { id: true, roomCode: true, mode: true, status: true } },
        },
      }),
      (prisma as any).match.update({
        where: { id: row.matchId },
        data:  { status: 'WAITING', playerBId: user.id },
      }),
    ]);

    await createNotification({
      userId: row.fromId,
      kind:   'duel_invite_accepted',
      payload: {
        inviteId: row.id,
        roomCode: row.match.roomCode,
        byUser:   { id: user.id, displayName: user.displayName, avatarUrl: user.avatarUrl },
      },
    });
    await markDuelInviteNotificationResolved(user.id, inviteId);

    return reply.send({ invite: serialiseInvite(updated) });
  });

  // ----- Deny (recipient) -----------------------------------------------
  app.post('/:inviteId/deny', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const { inviteId } = req.params as { inviteId: string };
    const row = await (prisma as any).duelInvite.findUnique({
      where: { id: inviteId },
      include: { match: true },
    });
    if (!row || row.toId !== user.id) return reply.code(404).send({ error: 'Invite not found' });
    if (row.status !== 'PENDING')     return reply.code(409).send({ error: 'Invite is no longer pending' });

    const [updated] = await Promise.all([
      (prisma as any).duelInvite.update({
        where: { id: inviteId },
        data:  { status: 'DENIED', resolvedAt: new Date() },
        include: {
          from:  { select: { id: true, displayName: true, avatarUrl: true } },
          to:    { select: { id: true, displayName: true, avatarUrl: true } },
          match: { select: { id: true, roomCode: true, mode: true, status: true } },
        },
      }),
      (prisma as any).match.update({
        where: { id: row.matchId },
        data:  { status: 'ABANDONED', finishedAt: new Date() },
      }),
    ]);

    await createNotification({
      userId: row.fromId,
      kind:   'duel_invite_denied',
      payload: {
        inviteId: row.id,
        byUser:   { id: user.id, displayName: user.displayName, avatarUrl: user.avatarUrl },
      },
    });
    await markDuelInviteNotificationResolved(user.id, inviteId);

    return reply.send({ invite: serialiseInvite(updated) });
  });

  // ----- Cancel (sender) ------------------------------------------------
  app.post('/:inviteId/cancel', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const { inviteId } = req.params as { inviteId: string };
    const row = await (prisma as any).duelInvite.findUnique({
      where: { id: inviteId },
      include: { match: true },
    });
    if (!row || row.fromId !== user.id) return reply.code(404).send({ error: 'Invite not found' });
    if (row.status !== 'PENDING')       return reply.code(409).send({ error: 'Invite is no longer pending' });

    const [updated] = await Promise.all([
      (prisma as any).duelInvite.update({
        where: { id: inviteId },
        data:  { status: 'CANCELED', resolvedAt: new Date() },
        include: {
          from:  { select: { id: true, displayName: true, avatarUrl: true } },
          to:    { select: { id: true, displayName: true, avatarUrl: true } },
          match: { select: { id: true, roomCode: true, mode: true, status: true } },
        },
      }),
      (prisma as any).match.update({
        where: { id: row.matchId },
        data:  { status: 'ABANDONED', finishedAt: new Date() },
      }),
    ]);

    return reply.send({ invite: serialiseInvite(updated) });
  });
}
