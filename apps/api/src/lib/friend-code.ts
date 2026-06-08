import { randomInt } from 'node:crypto';
import { prisma } from './db.js';

/**
 * Friend codes are 8 characters drawn from a Crockford-ish alphabet that
 * drops the lookalikes 0/O and 1/I/L. Short enough to read aloud, long
 * enough that the keyspace (32^8 ≈ 1.1 trillion) makes collisions a
 * non-issue at any realistic user count.
 */
const FRIEND_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const FRIEND_CODE_LEN = 8;

export function createFriendCode() {
  let out = '';
  for (let i = 0; i < FRIEND_CODE_LEN; i += 1) {
    out += FRIEND_CODE_ALPHABET[randomInt(0, FRIEND_CODE_ALPHABET.length)];
  }
  return out;
}

export function normaliseFriendCode(input: string) {
  return input.trim().toUpperCase().replace(/[\s-]/g, '');
}

/**
 * Returns the user's friend code, generating one if they don't have it yet.
 * Used to backfill on first read for users created before the column landed.
 */
export async function ensureFriendCode(userId: string): Promise<string> {
  const user = await (prisma as any).user.findUnique({
    where: { id: userId },
    select: { friendCode: true },
  });
  if (user?.friendCode) return user.friendCode;

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = createFriendCode();
    try {
      await (prisma as any).user.update({
        where: { id: userId },
        data: { friendCode: code },
      });
      return code;
    } catch {
      // unique-violation: try again with a fresh code
    }
  }
  throw new Error('Could not allocate friend code');
}

/**
 * Mint a fresh friend code for the user. Used by the manual regenerate flow,
 * mostly when a user has shared their code with someone who keeps inviting
 * them and they want to invalidate it.
 */
export async function regenerateFriendCode(userId: string): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = createFriendCode();
    try {
      await (prisma as any).user.update({
        where: { id: userId },
        data: { friendCode: code },
      });
      return code;
    } catch {
      /* try again */
    }
  }
  throw new Error('Could not allocate friend code');
}
