import { prisma } from './db.js';

/**
 * Canonicalise a user pair so the lower-id user is always slotted as A.
 * Lets Friendship rows have a single composite unique key.
 */
export function canonicalPair(a: string, b: string): { userAId: string; userBId: string } {
  return a < b ? { userAId: a, userBId: b } : { userAId: b, userBId: a };
}

export async function getFriendship(a: string, b: string) {
  if (a === b) return null;
  const { userAId, userBId } = canonicalPair(a, b);
  return (prisma as any).friendship.findUnique({
    where: { userAId_userBId: { userAId, userBId } },
  });
}

export async function areFriends(a: string, b: string) {
  return Boolean(await getFriendship(a, b));
}

export async function createFriendship(a: string, b: string) {
  const { userAId, userBId } = canonicalPair(a, b);
  return (prisma as any).friendship.upsert({
    where: { userAId_userBId: { userAId, userBId } },
    create: { userAId, userBId },
    update: {},
  });
}

export async function deleteFriendship(a: string, b: string) {
  const { userAId, userBId } = canonicalPair(a, b);
  await (prisma as any).friendship.deleteMany({
    where: { userAId, userBId },
  });
}

/**
 * Return the public-facing view of a user as a friend list entry. Includes
 * best wpm so the frontend can render it without a second round-trip.
 */
export async function friendListEntry(viewerId: string, otherId: string) {
  const [other, best] = await Promise.all([
    (prisma as any).user.findUnique({
      where: { id: otherId },
      select: { id: true, displayName: true, avatarUrl: true },
    }),
    (prisma as any).test.findFirst({
      where: { userId: otherId, accuracy: { gte: 70 } },
      orderBy: { wpm: 'desc' },
      select: { wpm: true, accuracy: true, mode: true, createdAt: true },
    }),
  ]);

  if (!other) return null;
  return {
    id: other.id,
    displayName: other.displayName,
    avatarUrl: other.avatarUrl,
    bestWpm: best?.wpm ?? null,
    bestAccuracy: best?.accuracy ?? null,
    bestMode: best?.mode ?? null,
    bestAt: best?.createdAt?.toISOString() ?? null,
  };
}
