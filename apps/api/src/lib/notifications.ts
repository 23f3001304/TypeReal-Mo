import { prisma } from './db.js';
import { emitToUser } from '../realtime/user.js';
import { sendWebPushNotification } from './web-push.js';

export type NotificationKind =
  | 'friend_request'
  | 'friend_accepted'
  | 'friend_denied'
  | 'duel_invite'
  | 'duel_invite_accepted'
  | 'duel_invite_denied'
  | 'duel_invite_expired';

interface CreateNotificationInput {
  userId: string;
  kind: NotificationKind;
  payload: Record<string, unknown>;
}

/**
 * Persist a notification, push it down the user's personal socket if they
 * have one connected, and fan it out through Web Push for closed browsers.
 * Both live pushes are best-effort; the persisted row is the source of truth.
 */
export async function createNotification({ userId, kind, payload }: CreateNotificationInput) {
  const row = await (prisma as any).notification.create({
    data: {
      userId,
      kind,
      payload: JSON.stringify(payload),
    },
  });

  const serialised = serialiseNotification(row);
  emitToUser(userId, 'notification:new', serialised);
  void sendWebPushNotification(userId, serialised).catch(() => {
    // Stored notification is still available in the bell on next open.
  });
  return serialised;
}

export function serialiseNotification(row: any) {
  let payload: Record<string, unknown> = {};
  try { payload = JSON.parse(row.payload); } catch { /* ignore */ }
  return {
    id: row.id,
    kind: row.kind as NotificationKind,
    payload,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}
