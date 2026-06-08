import webPush from 'web-push';
import { env, webOrigin } from '../env.js';
import { prisma } from './db.js';
import type { NotificationKind } from './notifications.js';

interface PushNotificationRecord {
  id: string;
  kind: NotificationKind;
  payload: Record<string, unknown>;
  createdAt: string;
}

interface StoredPushSubscription {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

const vapidConfigured = Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);

if (vapidConfigured) {
  webPush.setVapidDetails(
    env.VAPID_SUBJECT ?? `mailto:admin@${new URL(webOrigin).hostname}`,
    env.VAPID_PUBLIC_KEY!,
    env.VAPID_PRIVATE_KEY!,
  );
}

export const vapidPublicKey = env.VAPID_PUBLIC_KEY ?? null;

export function isWebPushConfigured() {
  return vapidConfigured;
}

export async function sendWebPushNotification(
  userId: string,
  record: PushNotificationRecord,
) {
  if (!vapidConfigured) return;

  const subscriptions = await (prisma as any).pushSubscription.findMany({
    where: { userId },
    select: {
      id: true,
      endpoint: true,
      p256dh: true,
      auth: true,
    },
  }) as StoredPushSubscription[];

  if (subscriptions.length === 0) return;

  const payload = JSON.stringify(toWebPushPayload(record));

  await Promise.allSettled(
    subscriptions.map(async (subscription) => {
      try {
        await webPush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: {
              p256dh: subscription.p256dh,
              auth: subscription.auth,
            },
          },
          payload,
          {
            TTL: 60 * 60,
            urgency: record.kind === 'duel_invite' ? 'high' : 'normal',
          },
        );
      } catch (err) {
        if (isDeadSubscriptionError(err)) {
          await (prisma as any).pushSubscription.deleteMany({
            where: { id: subscription.id },
          });
        }
      }
    }),
  );
}

function toWebPushPayload(record: PushNotificationRecord) {
  const { title, body } = describePushNotification(record);
  return {
    title,
    body,
    tag: record.id,
    notificationId: record.id,
    kind: record.kind,
    url: notificationUrl(record.kind, record.payload),
    createdAt: record.createdAt,
  };
}

function describePushNotification(record: PushNotificationRecord) {
  const p = record.payload as Record<string, any>;
  const fromName = p?.from?.displayName ?? p?.byUser?.displayName ?? 'Someone';

  switch (record.kind) {
    case 'friend_request':
      return {
        title: 'New friend request',
        body: `${fromName} wants to be your friend on TypeReal.`,
      };
    case 'friend_accepted':
      return {
        title: 'Friend request accepted',
        body: `${fromName} is now your friend.`,
      };
    case 'friend_denied':
      return {
        title: 'Friend request declined',
        body: `${fromName} declined your request.`,
      };
    case 'duel_invite':
      return {
        title: 'Duel invite',
        body: `${fromName} wants to race you. Two minutes to answer.`,
      };
    case 'duel_invite_accepted':
      return {
        title: 'Duel accepted',
        body: `${fromName} is in. Heading to the room.`,
      };
    case 'duel_invite_denied':
      return {
        title: 'Duel declined',
        body: `${fromName} passed on the duel.`,
      };
    case 'duel_invite_expired':
      return {
        title: 'Duel invite expired',
        body: `${fromName} did not answer in time.`,
      };
    default:
      return { title: 'TypeReal', body: '' };
  }
}

function notificationUrl(kind: NotificationKind, payload: Record<string, unknown>) {
  if (kind === 'duel_invite_accepted' && typeof payload.roomCode === 'string') {
    return `/duel/${encodeURIComponent(payload.roomCode)}`;
  }

  if (
    kind === 'friend_request' ||
    kind === 'friend_accepted' ||
    kind === 'friend_denied' ||
    kind === 'duel_invite' ||
    kind === 'duel_invite_denied' ||
    kind === 'duel_invite_expired'
  ) {
    return '/friends';
  }

  return '/';
}

function isDeadSubscriptionError(err: unknown) {
  if (!err || typeof err !== 'object') return false;
  const statusCode = (err as { statusCode?: number }).statusCode;
  return statusCode === 404 || statusCode === 410;
}
