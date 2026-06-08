import { PrismaClient } from '@prisma/client';

/**
 * Single Prisma client shared across the process.
 * Logs queries in dev for visibility while wiring up the auth flow.
 */
export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});
