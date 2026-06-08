import { prisma } from './db.js';

export const MATCH_IDLE_EXPIRE_MS = 20 * 60 * 1000;

const TERMINAL_MATCH_STATUSES = new Set(['FINISHED', 'ABANDONED', 'EXPIRED']);

export function isTerminalMatchStatus(status: string) {
  return TERMINAL_MATCH_STATUSES.has(status);
}

export function canExpireMatchStatus(status: string) {
  return !isTerminalMatchStatus(status);
}

export function isMatchIdleExpired(match: {
  status: string;
  createdAt: Date;
  updatedAt?: Date | null;
}, now = Date.now()) {
  if (!canExpireMatchStatus(match.status)) return false;
  const lastActivity = (match.updatedAt ?? match.createdAt).getTime();
  return now - lastActivity >= MATCH_IDLE_EXPIRE_MS;
}

export async function expireMatchById(id: string) {
  const now = new Date();
  const result = await (prisma as any).match.updateMany({
    where: {
      id,
      status: { notIn: [...TERMINAL_MATCH_STATUSES] },
    },
    data: {
      status: 'EXPIRED',
      finishedAt: now,
      updatedAt: now,
    },
  });
  return result.count > 0;
}

export async function touchMatchActivity(id: string) {
  await (prisma as any).match.update({
    where: { id },
    data: { updatedAt: new Date() },
  }).catch(() => undefined);
}
