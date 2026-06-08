import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { createHash, randomBytes } from 'node:crypto';
import { generateState, OAuth2RequestError } from 'arctic';
import { prisma } from '../lib/db.js';
import { lucia, validateRequest, startSession, endSession } from '../lib/auth.js';
import { sendMagicLink } from '../lib/email.js';
import { google, fetchGoogleProfile } from '../lib/oauth.js';
import { isFirebaseConfigured, verifyFirebaseIdToken } from '../lib/firebase.js';
import { env, webOrigin } from '../env.js';
import { sendCachedJson } from '../lib/http-cache.js';

const MAGIC_LINK_TTL_MS = 10 * 60 * 1000; // 10 minutes per working doc §5
const MAGIC_LINK_DUPLICATE_GRACE_MS = 60 * 1000;

const emailRequestSchema = z.object({
  email: z.string().email().max(254),
  mode: z.enum(['login', 'signup']),
});

const emailVerifySchema = z.object({
  token: z.string().min(32).max(128),
});

const firebaseAuthSchema = z.object({
  idToken: z.string().min(40),
});

function hashToken(raw: string) {
  return createHash('sha256').update(raw).digest('hex');
}

function nameFromEmail(email: string) {
  const local = email.split('@')[0] ?? 'typist';
  // capitalise first letter, strip dots/numbers - minimal default
  const cleaned = local.replace(/[._-]+/g, ' ').replace(/\d+$/, '').trim();
  return cleaned.length ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : 'Typist';
}

function authLog(message: string) {
  console.log(`[auth] ${message}`);
}

function buildVerifyUrl(token: string) {
  const url = new URL(env.WEB_VERIFY_URL);
  url.pathname = url.pathname.replace(/\/{2,}/g, '/');
  url.searchParams.set('token', token);
  return url.toString();
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function authRoutes(app: FastifyInstance) {
  // -------------------------------------------------------------- GET /me
  app.get('/me', async (req: FastifyRequest, reply: FastifyReply) => {
    authLog('/me hit');
    const { user } = await validateRequest(req, reply);
    if (!user) {
      return sendCachedJson(req, reply, { user: null }, { vary: 'Cookie' });
    }
    return sendCachedJson(req, reply, {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        avatarUrl: null,
      },
    }, { vary: 'Cookie' });
  });

  // ------------------------------------------------ POST /email/request
  // Generate a magic-link token, store its hash, send the link via email.
  // Tight rate limit: 5 per minute per IP, 60 per hour (working doc §5).
  app.post('/email/request', {
    config: {
      rateLimit: { max: 5, timeWindow: '1 minute' },
    },
  }, async (req, reply) => {
    authLog('/email/request hit');
    const parsed = emailRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      authLog('/email/request invalid payload');
      return reply.code(400).send({ error: 'Invalid payload', issues: parsed.error.flatten() });
    }
    const { email, mode } = parsed.data;

    authLog(`/email/request payload mode=${mode} email=${email}`);

    const existingUser = await prisma.user.findUnique({ where: { email } });

    if (mode === 'signup' && existingUser) {
      return reply.code(409).send({ error: 'An account with this email already exists. Please sign in instead.' });
    }

    if (mode === 'login' && !existingUser) {
      authLog(`login rejected because account does not exist email=${email}`);
      return reply
        .code(404)
        .send({ error: "Account doesn't exist. Create an account first." });
    }

    req.log.info({ email, mode }, 'magic-link request accepted');
    authLog(`magic-link request accepted mode=${mode} email=${email}`);
    const raw = randomBytes(32).toString('hex');
    const tokenHash = hashToken(raw);
    await prisma.verificationToken.create({
      data: {
        tokenHash,
        email,
        userId: existingUser?.id,
        mode,
        expiresAt: new Date(Date.now() + MAGIC_LINK_TTL_MS),
      },
    });
    const url = buildVerifyUrl(raw);
    try {
      await sendMagicLink({ to: email, url, mode });
      req.log.info({ email, mode }, 'magic-link sent');
      authLog(`magic-link sent mode=${mode} email=${email}`);
    } catch (err) {
      req.log.error({ err, email }, 'magic-link send failed');
      authLog(`magic-link send failed mode=${mode} email=${email}`);
    }

    return { ok: true };
  });

  // ------------------------------------------------- POST /email/verify
  // Exchange a magic-link token for a session. Creates the User row on signup.
  // Rate-limit guards against token brute-forcing (tokens are 256-bit so
  // this is belt + braces).
  app.post('/email/verify', {
    config: {
      rateLimit: { max: 20, timeWindow: '1 minute' },
    },
  }, async (req, reply) => {
    authLog('/email/verify hit');
    const parsed = emailVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      authLog('/email/verify invalid token payload');
      return reply.code(400).send({ error: 'Invalid token' });
    }
    const tokenHash = hashToken(parsed.data.token);

    const row = await prisma.verificationToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    const now = new Date();
    if (!row || row.expiresAt < now) {
      authLog('/email/verify expired or invalid link');
      return reply.code(400).send({ error: 'Link is invalid or expired' });
    }

    const findDuplicateUser = async () => {
      if (row.user) return row.user;
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const duplicateUser = row.userId
          ? await prisma.user.findUnique({ where: { id: row.userId } })
          : await prisma.user.findUnique({ where: { email: row.email } });
        if (duplicateUser) return duplicateUser;
        await delay(100);
      }
      return null;
    };

    if (row.consumedAt) {
      const consumedAge = now.getTime() - row.consumedAt.getTime();
      if (consumedAge > MAGIC_LINK_DUPLICATE_GRACE_MS) {
        authLog('/email/verify expired or invalid link');
        return reply.code(400).send({ error: 'Link is invalid or expired' });
      }

      const duplicateUser = await findDuplicateUser();

      if (!duplicateUser) {
        authLog('/email/verify duplicate link has no user');
        return reply.code(400).send({ error: 'Link is invalid or expired' });
      }

      authLog('/email/verify duplicate request accepted');
      await startSession(duplicateUser.id, reply);
      return {
        user: {
          id: duplicateUser.id,
          email: duplicateUser.email,
          displayName: duplicateUser.displayName,
          avatarUrl: null,
        },
      };
    }

    // Consume the token first, so a race can't double-spend it.
    const consumed = await prisma.verificationToken.updateMany({
      where: { id: row.id, consumedAt: null },
      data: { consumedAt: now },
    });

    if (consumed.count === 0) {
      const duplicateUser = await findDuplicateUser();
      if (!duplicateUser) {
        authLog('/email/verify duplicate race has no user');
        return reply.code(400).send({ error: 'Link is invalid or expired' });
      }

      authLog('/email/verify duplicate race accepted');
      await startSession(duplicateUser.id, reply);
      return {
        user: {
          id: duplicateUser.id,
          email: duplicateUser.email,
          displayName: duplicateUser.displayName,
          avatarUrl: null,
        },
      };
    }

    let user = row.user ?? (
      row.userId
        ? await prisma.user.findUnique({ where: { id: row.userId } })
        : await prisma.user.findUnique({ where: { email: row.email } })
    );

    if (!user) {
      user = await prisma.user.create({
        data: {
          email: row.email,
          displayName: nameFromEmail(row.email),
        },
      });
      await prisma.verificationToken.update({
        where: { id: row.id },
        data: { userId: user.id },
      });
    }

    await startSession(user.id, reply);

    return {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        avatarUrl: null,
      },
    };
  });

  // ---------------------------------------------- POST /firebase
  // Firebase handles the browser-side Google popup. The API verifies the
  // resulting Firebase ID token, then mints the same TypeReal/Lucia session
  // cookie used by email login, duels, history, and themes.
  app.post('/firebase', {
    config: {
      rateLimit: { max: 30, timeWindow: '1 hour' },
    },
  }, async (req, reply) => {
    authLog('/firebase hit');
    if (!isFirebaseConfigured) {
      return reply.code(503).send({ error: 'Firebase Auth is not configured.' });
    }

    const parsed = firebaseAuthSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid Firebase token' });
    }

    try {
      const decoded = await verifyFirebaseIdToken(parsed.data.idToken);
      const firebaseProviderId = `firebase:${decoded.uid}`;
      const email = typeof decoded.email === 'string' ? decoded.email : null;
      const emailVerified = decoded.email_verified === true;
      const displayName = email ? nameFromEmail(email) : 'Typist';

      let user = await prisma.user.findUnique({
        where: { googleId: firebaseProviderId },
      });

      if (!user && email && emailVerified) {
        user = await prisma.user.findUnique({ where: { email } });
        if (user && user.googleId !== firebaseProviderId) {
          user = await prisma.user.update({
            where: { id: user.id },
            data: {
              googleId: firebaseProviderId,
              avatarUrl: null,
            },
          });
        }
      }

      if (user && emailVerified && email && (user.displayName !== displayName || user.avatarUrl)) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: {
            displayName,
            avatarUrl: null,
          },
        });
      }

      if (!user) {
        user = await prisma.user.create({
          data: {
            googleId: firebaseProviderId,
            email: emailVerified ? email : null,
            displayName,
            avatarUrl: null,
          },
        });
      }

      await startSession(user.id, reply);

      return {
        user: {
          id: user.id,
          email: user.email,
          displayName: user.displayName,
          avatarUrl: null,
        },
      };
    } catch (err) {
      req.log.error({ err }, 'Firebase sign-in failed');
      return reply.code(401).send({ error: 'Firebase sign-in failed.' });
    }
  });

  // ---------------------------------------------------- POST /logout
  app.post('/logout', async (req, reply) => {
    authLog('/logout hit');
    const rawSessionId = req.cookies['tr_session'] ?? null;

    if (rawSessionId) {
      try {
        await endSession(rawSessionId, reply);
        authLog('/logout invalidated backend session');
      } catch (err) {
        req.log.error({ err }, 'logout failed to invalidate backend session');
        authLog('/logout failed to invalidate backend session');
      }
    } else {
      authLog('/logout no session cookie found');
    }

    const blankSessionCookie = lucia.createBlankSessionCookie();
    reply.setCookie(blankSessionCookie.name, blankSessionCookie.value, blankSessionCookie.attributes);
    return { ok: true };
  });

  // ============================================== GOOGLE OAUTH
  // GET /google         -> redirect to Google with state cookie
  // GET /google/callback -> handle return, create/find user, start session

  if (!google) {
    // Stub endpoints that explain the missing config - easier to debug
    // than the route 404'ing silently.
    app.get('/google', async (_req, reply) => {
      return reply
        .code(503)
        .send({ error: 'Google OAuth not configured. See apps/api/.env.example.' });
    });
    return;
  }

  app.get('/google', {
    config: {
      rateLimit: { max: 30, timeWindow: '1 hour' },
    },
  }, async (req, reply) => {
    authLog('/google hit');
    const state = generateState();
    const url = await google!.createAuthorizationURL(state, 'openid email');

    reply.setCookie('tr_oauth_state', state, {
      httpOnly: true,
      maxAge: 60 * 10,
      path: '/',
      secure: env.NODE_ENV === 'production',
      sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
    });

    return reply.redirect(url.toString());
  });

  app.get('/google/callback', async (req, reply) => {
    authLog('/google/callback hit');
    const query = req.query as { code?: string; state?: string };
    const cookieState = req.cookies['tr_oauth_state'];

    if (!query.code || !query.state || !cookieState || query.state !== cookieState) {
      return reply.code(400).send({ error: 'Invalid OAuth state' });
    }

    try {
      const tokens = await google!.validateAuthorizationCode(query.code, query.state);
      const profile = await fetchGoogleProfile(tokens.accessToken);

      // Find by googleId first, then by verified email, else create.
      let user = await prisma.user.findUnique({ where: { googleId: profile.sub } });
      if (!user && profile.email_verified) {
        user = await prisma.user.findUnique({ where: { email: profile.email } });
        if (user && !user.googleId) {
          user = await prisma.user.update({
            where: { id: user.id },
            data: { googleId: profile.sub, avatarUrl: null },
          });
        }
      }
      if (user && profile.email_verified && user.displayName !== nameFromEmail(profile.email)) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: { displayName: nameFromEmail(profile.email), avatarUrl: null },
        });
      }
      if (!user) {
        user = await prisma.user.create({
          data: {
            googleId: profile.sub,
            email: profile.email_verified ? profile.email : null,
            displayName: nameFromEmail(profile.email),
            avatarUrl: null,
          },
        });
      }

      await startSession(user.id, reply);

      // Clear the state cookie + bounce back into the app at /dashboard
      reply.clearCookie('tr_oauth_state', { path: '/' });
      return reply.redirect(`${webOrigin}/dashboard`);
    } catch (err) {
      if (err instanceof OAuth2RequestError) {
        return reply.code(400).send({ error: 'Google rejected the authorisation code' });
      }
      req.log.error(err);
      return reply.code(500).send({ error: 'OAuth callback failed' });
    }
  });
}
