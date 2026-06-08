import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { validateRequest } from '../lib/auth.js';
import { serialiseNotification } from '../lib/notifications.js';
import { vapidPublicKey } from '../lib/web-push.js';

async function requireUser(req: FastifyRequest, reply: FastifyReply) {
  const { user } = await validateRequest(req, reply);
  if (!user) {
    reply.code(401).send({ error: 'Sign in required' });
    return null;
  }
  return user;
}

const pushSubscribeSchema = z.object({
  endpoint: z.string().url(),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

const pushUnsubscribeSchema = z.object({
  endpoint: z.string().url(),
});

const READ_NOTIFICATION_KEEP = 10;

async function pruneReadNotifications(userId: string) {
  const oldRead = await (prisma as any).notification.findMany({
    where: {
      userId,
      readAt: { not: null },
    },
    orderBy: [
      { readAt: 'desc' },
      { createdAt: 'desc' },
    ],
    skip: READ_NOTIFICATION_KEEP,
    select: { id: true },
  });

  const ids = oldRead.map((row: any) => row.id);
  if (ids.length === 0) return ids;

  await (prisma as any).notification.deleteMany({
    where: {
      userId,
      id: { in: ids },
    },
  });
  return ids;
}

async function reconcileActionNotifications(userId: string, rows: any[]) {
  const now = new Date();
  const actionable = rows.filter((row) =>
    !row.readAt && (row.kind === 'friend_request' || row.kind === 'duel_invite'));
  if (actionable.length === 0) return rows;

  const requestIds = new Set<string>();
  const inviteIds = new Set<string>();
  const payloadByNotification = new Map<string, Record<string, any>>();

  for (const row of actionable) {
    let payload: Record<string, any> = {};
    try { payload = JSON.parse(row.payload); } catch { /* ignore malformed payloads */ }
    payloadByNotification.set(row.id, payload);

    if (row.kind === 'friend_request' && typeof payload.requestId === 'string') {
      requestIds.add(payload.requestId);
    }
    if (row.kind === 'duel_invite' && typeof payload.inviteId === 'string') {
      inviteIds.add(payload.inviteId);
    }
  }

  const [pendingRequests, pendingInvites] = await Promise.all([
    requestIds.size > 0
      ? (prisma as any).friendRequest.findMany({
          where: {
            id: { in: [...requestIds] },
            toId: userId,
            status: 'PENDING',
          },
          select: { id: true },
        })
      : Promise.resolve([]),
    inviteIds.size > 0
      ? (prisma as any).duelInvite.findMany({
          where: {
            id: { in: [...inviteIds] },
            toId: userId,
            status: 'PENDING',
            expiresAt: { gt: now },
          },
          select: { id: true },
        })
      : Promise.resolve([]),
  ]);

  const pendingRequestIds = new Set(pendingRequests.map((row: any) => row.id));
  const pendingInviteIds = new Set(pendingInvites.map((row: any) => row.id));
  const resolvedNotificationIds = actionable
    .filter((row) => {
      const payload = payloadByNotification.get(row.id);
      if (row.kind === 'friend_request') {
        return !payload?.requestId || !pendingRequestIds.has(payload.requestId);
      }
      return !payload?.inviteId || !pendingInviteIds.has(payload.inviteId);
    })
    .map((row) => row.id);

  if (resolvedNotificationIds.length === 0) return rows;

  await (prisma as any).notification.updateMany({
    where: {
      id: { in: resolvedNotificationIds },
      userId,
      readAt: null,
    },
    data: { readAt: now },
  });

  const resolved = new Set(resolvedNotificationIds);
  return rows.map((row) => resolved.has(row.id) ? { ...row, readAt: row.readAt ?? now } : row);
}

export async function notificationsRoutes(app: FastifyInstance) {
  app.get('/push/public-key', async () => ({
    publicKey: vapidPublicKey,
  }));

  app.post('/push/subscribe', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const parsed = pushSubscribeSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid push subscription' });
    }

    const userAgentHeader = req.headers['user-agent'];
    const userAgent = Array.isArray(userAgentHeader)
      ? userAgentHeader.join(' ')
      : userAgentHeader;
    const expirationTime = parsed.data.expirationTime
      ? new Date(parsed.data.expirationTime)
      : null;

    await (prisma as any).pushSubscription.upsert({
      where: { endpoint: parsed.data.endpoint },
      update: {
        userId: user.id,
        p256dh: parsed.data.keys.p256dh,
        auth: parsed.data.keys.auth,
        expirationTime,
        userAgent,
      },
      create: {
        userId: user.id,
        endpoint: parsed.data.endpoint,
        p256dh: parsed.data.keys.p256dh,
        auth: parsed.data.keys.auth,
        expirationTime,
        userAgent,
      },
    });

    return reply.send({ ok: true });
  });

  app.delete('/push/subscribe', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const parsed = pushUnsubscribeSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid push subscription' });
    }

    const result = await (prisma as any).pushSubscription.deleteMany({
      where: {
        endpoint: parsed.data.endpoint,
        userId: user.id,
      },
    });

    return reply.send({ deleted: result.count });
  });

  // List recent notifications. Capped to a reasonable window so the bell
  // dropdown never tries to render thousands.
  app.get('/', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const rows = await (prisma as any).notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const reconciledRows = await reconcileActionNotifications(user.id, rows);
    const prunedIds = new Set(await pruneReadNotifications(user.id));

    const unread = await (prisma as any).notification.count({
      where: { userId: user.id, readAt: null },
    });

    return reply.send({
      notifications: reconciledRows
        .filter((row) => !prunedIds.has(row.id))
        .map(serialiseNotification),
      unread,
    });
  });

  // Just the unread count, for cheap polling fallback if the socket drops.
  app.get('/unread-count', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const unread = await (prisma as any).notification.count({
      where: { userId: user.id, readAt: null },
    });
    return reply.send({ unread });
  });

  // Mark a single notification as read.
  app.post('/:id/read', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const { id } = req.params as { id: string };
    const result = await (prisma as any).notification.updateMany({
      where: { id, userId: user.id, readAt: null },
      data:  { readAt: new Date() },
    });
    const removed = await pruneReadNotifications(user.id);
    return reply.send({ updated: result.count, removed });
  });

  // Mark every unread notification as read.
  app.post('/read-all', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const result = await (prisma as any).notification.updateMany({
      where: { userId: user.id, readAt: null },
      data:  { readAt: new Date() },
    });
    const removed = await pruneReadNotifications(user.id);
    return reply.send({ updated: result.count, removed });
  });

  // Remove one notification from the bell.
  app.delete('/:id', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const { id } = req.params as { id: string };
    const result = await (prisma as any).notification.deleteMany({
      where: { id, userId: user.id },
    });
    return reply.send({ deleted: result.count });
  });
}
