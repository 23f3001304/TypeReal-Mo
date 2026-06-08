import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { validateRequest } from '../lib/auth.js';
import { ensureFriendCode, regenerateFriendCode } from '../lib/friend-code.js';

async function requireUser(req: FastifyRequest, reply: FastifyReply) {
  const { user } = await validateRequest(req, reply);
  if (!user) {
    reply.code(401).send({ error: 'Sign in required' });
    return null;
  }
  return user;
}

export async function meRoutes(app: FastifyInstance) {
  // Current user info, with friend code (lazily generated on first read for
  // accounts that pre-date the column).
  app.get('/', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const friendCode = await ensureFriendCode(user.id);
    return reply.send({
      me: {
        id: user.id,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        email: user.email,
        friendCode,
      },
    });
  });

  // Burn the existing friend code and mint a new one. Useful if a user has
  // shared their code in a context they regret.
  app.post('/friend-code/regenerate', {
    config: { rateLimit: { max: 10, timeWindow: '1 hour' } },
  }, async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;

    const friendCode = await regenerateFriendCode(user.id);
    return reply.send({ friendCode });
  });
}
