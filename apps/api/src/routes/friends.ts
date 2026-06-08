import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { validateRequest } from '../lib/auth.js';
import { normaliseFriendCode } from '../lib/friend-code.js';
import {
  areFriends,
  createFriendship,
  deleteFriendship,
  friendListEntry,
} from '../lib/friends.js';
import { createNotification } from '../lib/notifications.js';
import { getGhostBest, modeFingerprint } from '../lib/test-queries.js';

async function requireUser(req: FastifyRequest, reply: FastifyReply) {
  const { user } = await validateRequest(req, reply);
  if (!user) {
    reply.code(401).send({ error: 'Sign in required' });
    return null;
  }
  return user;
}

const sendRequestSchema = z.object({
  friendCode: z.string().min(4).max(32),
  message:    z.string().max(140).optional(),
});

const bestQuerySchema = z.object({
  mode:       z.string().min(1),
  modeParams: z.string().optional(), // JSON-encoded; matches client behaviour
});

function serialiseRequest(row: any) {
  return {
    id:         row.id,
    fromId:     row.fromId,
    toId:       row.toId,
    status:     row.status,
    message:    row.message,
    createdAt:  row.createdAt.toISOString(),
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    from: row.from ? {
      id:          row.from.id,
      displayName: row.from.displayName,
      avatarUrl:   row.from.avatarUrl,
    } : undefined,
    to: row.to ? {
      id:          row.to.id,
      displayName: row.to.displayName,
      avatarUrl:   row.to.avatarUrl,
    } : undefined,
  };
}

async function markFriendRequestNotificationResolved(userId: string, requestId: string) {
  try {
    await (prisma as any).notification.updateMany({
      where: {
        userId,
        kind: 'friend_request',
        readAt: null,
        payload: { contains: requestId },
      },
      data: { readAt: new Date() },
    });
  } catch {
    // The request state changed successfully; notification cleanup is cosmetic.
  }
}

export async function friendsRoutes(app: FastifyInstance) {
  // ----- Friends list ---------------------------------------------------
  app.get('/', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const rows = await (prisma as any).friendship.findMany({
      where: { OR: [{ userAId: user.id }, { userBId: user.id }] },
      orderBy: { createdAt: 'desc' },
      select: { userAId: true, userBId: true, createdAt: true },
    });

    const friendIds = rows.map((r: any) => (r.userAId === user.id ? r.userBId : r.userAId));
    const entries = await Promise.all(friendIds.map((id: string) => friendListEntry(user.id, id)));

    return reply.send({
      friends: entries.filter(Boolean),
    });
  });

  // ----- Unfriend -------------------------------------------------------
  const unfriend = async (req: FastifyRequest, reply: FastifyReply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const { friendId } = req.params as { friendId: string };
    if (friendId === user.id) {
      return reply.code(400).send({ error: 'Cannot unfriend yourself' });
    }
    await deleteFriendship(user.id, friendId);
    return reply.send({ ok: true });
  };

  app.post('/:friendId/unfriend', unfriend);
  app.delete('/:friendId', unfriend);

  // ----- Friend's best run for race-mode --------------------------------
  app.get('/:friendId/best', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const { friendId } = req.params as { friendId: string };
    if (!(await areFriends(user.id, friendId))) {
      return reply.code(403).send({ error: 'Not friends with that user' });
    }

    const parsed = bestQuerySchema.safeParse(req.query ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid query', issues: parsed.error.flatten() });
    }

    let modeParams: Record<string, unknown> = {};
    try { modeParams = parsed.data.modeParams ? JSON.parse(parsed.data.modeParams) : {}; } catch { /* ignore */ }

    const fingerprint = modeFingerprint(parsed.data.mode, modeParams);
    const best = await getGhostBest(friendId, parsed.data.mode, fingerprint);

    return reply.send({ best });
  });

  // ----- Pending requests (in + out) ------------------------------------
  app.get('/requests', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const [incoming, outgoing] = await Promise.all([
      (prisma as any).friendRequest.findMany({
        where: { toId: user.id, status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
        include: { from: { select: { id: true, displayName: true, avatarUrl: true } } },
      }),
      (prisma as any).friendRequest.findMany({
        where: { fromId: user.id, status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
        include: { to:   { select: { id: true, displayName: true, avatarUrl: true } } },
      }),
    ]);

    return reply.send({
      incoming: incoming.map(serialiseRequest),
      outgoing: outgoing.map(serialiseRequest),
    });
  });

  // ----- Send a friend request by code ----------------------------------
  app.post('/requests', {
    config: { rateLimit: { max: 30, timeWindow: '1 hour' } },
  }, async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const parsed = sendRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid request', issues: parsed.error.flatten() });
    }

    const code = normaliseFriendCode(parsed.data.friendCode);
    if (!code) {
      return reply.code(400).send({ error: 'Friend code is required' });
    }

    const target = await (prisma as any).user.findUnique({
      where: { friendCode: code },
      select: { id: true, displayName: true, avatarUrl: true },
    });
    if (!target) return reply.code(404).send({ error: 'No one matches that friend code' });
    if (target.id === user.id) return reply.code(400).send({ error: 'You cannot befriend yourself' });

    if (await areFriends(user.id, target.id)) {
      return reply.code(409).send({ error: 'You are already friends with this person' });
    }

    // If the other side already has a pending request *to* us, treat this
    // call as an acceptance instead of opening a parallel request.
    const reverse = await (prisma as any).friendRequest.findFirst({
      where: { fromId: target.id, toId: user.id, status: 'PENDING' },
    });
    if (reverse) {
      const [updated] = await Promise.all([
        (prisma as any).friendRequest.update({
          where: { id: reverse.id },
          data:  { status: 'ACCEPTED', resolvedAt: new Date() },
          include: {
            from: { select: { id: true, displayName: true, avatarUrl: true } },
            to:   { select: { id: true, displayName: true, avatarUrl: true } },
          },
        }),
        createFriendship(user.id, target.id),
      ]);

      await createNotification({
        userId: target.id,
        kind:   'friend_accepted',
        payload: { byUser: { id: user.id, displayName: user.displayName } },
      });
      await markFriendRequestNotificationResolved(user.id, reverse.id);

      return reply.send({ request: serialiseRequest(updated), accepted: true });
    }

    const existing = await (prisma as any).friendRequest.findFirst({
      where: { fromId: user.id, toId: target.id, status: 'PENDING' },
    });
    if (existing) {
      return reply.code(409).send({ error: 'You already sent this person a request' });
    }

    const row = await (prisma as any).friendRequest.create({
      data: {
        fromId:  user.id,
        toId:    target.id,
        message: parsed.data.message ?? null,
      },
      include: {
        from: { select: { id: true, displayName: true, avatarUrl: true } },
        to:   { select: { id: true, displayName: true, avatarUrl: true } },
      },
    });

    await createNotification({
      userId: target.id,
      kind:   'friend_request',
      payload: {
        requestId: row.id,
        from: { id: user.id, displayName: user.displayName, avatarUrl: user.avatarUrl },
        message: row.message,
      },
    });

    return reply.code(201).send({ request: serialiseRequest(row) });
  });

  // ----- Accept --------------------------------------------------------
  app.post('/requests/:requestId/accept', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const { requestId } = req.params as { requestId: string };
    const row = await (prisma as any).friendRequest.findUnique({
      where: { id: requestId },
    });
    if (!row || row.toId !== user.id) return reply.code(404).send({ error: 'Request not found' });
    if (row.status !== 'PENDING')     return reply.code(409).send({ error: 'Request is no longer pending' });

    const [updated] = await Promise.all([
      (prisma as any).friendRequest.update({
        where: { id: requestId },
        data:  { status: 'ACCEPTED', resolvedAt: new Date() },
        include: {
          from: { select: { id: true, displayName: true, avatarUrl: true } },
          to:   { select: { id: true, displayName: true, avatarUrl: true } },
        },
      }),
      createFriendship(row.fromId, row.toId),
    ]);

    await createNotification({
      userId: row.fromId,
      kind:   'friend_accepted',
      payload: { byUser: { id: user.id, displayName: user.displayName } },
    });
    await markFriendRequestNotificationResolved(user.id, requestId);

    return reply.send({ request: serialiseRequest(updated) });
  });

  // ----- Deny ----------------------------------------------------------
  app.post('/requests/:requestId/deny', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const { requestId } = req.params as { requestId: string };
    const row = await (prisma as any).friendRequest.findUnique({
      where: { id: requestId },
    });
    if (!row || row.toId !== user.id) return reply.code(404).send({ error: 'Request not found' });
    if (row.status !== 'PENDING')     return reply.code(409).send({ error: 'Request is no longer pending' });

    const updated = await (prisma as any).friendRequest.update({
      where: { id: requestId },
      data:  { status: 'DENIED', resolvedAt: new Date() },
      include: {
        from: { select: { id: true, displayName: true, avatarUrl: true } },
        to:   { select: { id: true, displayName: true, avatarUrl: true } },
      },
    });

    await createNotification({
      userId: row.fromId,
      kind:   'friend_denied',
      payload: { byUser: { id: user.id, displayName: user.displayName } },
    });
    await markFriendRequestNotificationResolved(user.id, requestId);

    return reply.send({ request: serialiseRequest(updated) });
  });

  // ----- Cancel (by sender) -------------------------------------------
  app.post('/requests/:requestId/cancel', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const { requestId } = req.params as { requestId: string };
    const row = await (prisma as any).friendRequest.findUnique({
      where: { id: requestId },
    });
    if (!row || row.fromId !== user.id) return reply.code(404).send({ error: 'Request not found' });
    if (row.status !== 'PENDING')       return reply.code(409).send({ error: 'Request is no longer pending' });

    const updated = await (prisma as any).friendRequest.update({
      where: { id: requestId },
      data:  { status: 'CANCELED', resolvedAt: new Date() },
      include: {
        from: { select: { id: true, displayName: true, avatarUrl: true } },
        to:   { select: { id: true, displayName: true, avatarUrl: true } },
      },
    });

    return reply.send({ request: serialiseRequest(updated) });
  });
}
