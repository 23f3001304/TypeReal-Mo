import { z } from 'zod';

const keySchema = z.object({
  k: z.string().min(1).max(20),
  t: z.number().nonnegative().optional(),
  c: z.boolean().optional(),
});

export const joinSchema = z.object({ roomCode: z.string().min(3).max(16) });

export const optionsSchema = z.object({
  mode: z.unknown().optional(),
  modeParams: z.unknown().optional(),
});

export const readySchema = z.object({ ready: z.boolean().optional() }).optional();

export const keyPayloadSchema = z.union([
  keySchema,
  z.object({ events: z.array(keySchema).min(1).max(40) }),
]);
