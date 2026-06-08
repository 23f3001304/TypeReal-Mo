import { Lucia, type Session, type User } from 'lucia';
import { PrismaAdapter } from '@lucia-auth/adapter-prisma';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { prisma } from './db.js';
import { env } from '../env.js';

const adapter = new PrismaAdapter(prisma.session, prisma.user);
const isProduction = env.NODE_ENV === 'production';

export const lucia = new Lucia(adapter, {
  sessionCookie: {
    name: 'tr_session',
    expires: false, // session lifetime is controlled by `expiresAt` in DB
    attributes: {
      secure: isProduction,
      sameSite: isProduction ? 'none' : 'lax',
    },
  },
  getUserAttributes: (attrs) => ({
    email: attrs.email,
    googleId: attrs.googleId,
    displayName: attrs.displayName,
    avatarUrl: attrs.avatarUrl,
  }),
});

declare module 'lucia' {
  interface Register {
    Lucia: typeof lucia;
    DatabaseUserAttributes: {
      email: string | null;
      googleId: string | null;
      displayName: string;
      avatarUrl: string | null;
    };
  }
}

/**
 * Read the session cookie off the incoming request, validate it via Lucia,
 * and rotate it if Lucia decided it was time. Returns `null` for both
 * when the request is anonymous.
 */
export async function validateRequest(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<{ user: User; session: Session } | { user: null; session: null }> {
  const sessionId = req.cookies[lucia.sessionCookieName];
  if (!sessionId) return { user: null, session: null };

  const { session, user } = await lucia.validateSession(sessionId);

  // Lucia tells us to rotate the cookie (fresh=true) or clear it (session=null).
  if (session && session.fresh) {
    const cookie = lucia.createSessionCookie(session.id);
    reply.setCookie(cookie.name, cookie.value, cookie.attributes);
  }
  if (!session) {
    const cookie = lucia.createBlankSessionCookie();
    reply.setCookie(cookie.name, cookie.value, cookie.attributes);
    return { user: null, session: null };
  }

  return { user: user!, session };
}

/** Issue a fresh session cookie for the given user. */
export async function startSession(userId: string, reply: FastifyReply) {
  const session = await lucia.createSession(userId, {});
  const cookie = lucia.createSessionCookie(session.id);
  reply.setCookie(cookie.name, cookie.value, cookie.attributes);
  return session;
}

/** Invalidate the current session and clear the cookie. */
export async function endSession(
  sessionId: string | null,
  reply: FastifyReply,
) {
  if (sessionId) {
    await lucia.invalidateSession(sessionId);
    await prisma.session.deleteMany({ where: { id: sessionId } });
  }
  const cookie = lucia.createBlankSessionCookie();
  reply.setCookie(cookie.name, cookie.value, cookie.attributes);
}
