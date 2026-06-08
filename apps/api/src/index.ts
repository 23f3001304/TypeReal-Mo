import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { env, isGoogleConfigured, webOrigin } from './env.js';
import { authRoutes } from './routes/auth.js';
import { testsRoutes } from './routes/tests.js';
import { themesRoutes } from './routes/themes.js';
import { matchesRoutes } from './routes/matches.js';
import { meRoutes } from './routes/me.js';
import { friendsRoutes } from './routes/friends.js';
import { notificationsRoutes } from './routes/notifications.js';
import { duelInvitesRoutes } from './routes/duel-invites.js';
import { setupMatchRealtime } from './realtime/matches.js';
import { setupUserRealtime } from './realtime/user.js';
import { prisma } from './lib/db.js';

const app = Fastify({
  logger: { level: env.NODE_ENV === 'development' ? 'info' : 'warn' },
  // Reverse-proxy aware so rate-limit sees the real client IP behind nginx/Fly/Vercel.
  trustProxy: env.NODE_ENV === 'production',
});

console.log(`[api] booting in ${env.NODE_ENV} mode`);
console.log(`[api] email provider: ${env.EMAIL_PROVIDER}`);
await prisma.$connect()
  .then(() => console.log('[api] database connection ready'))
  .catch((err) => app.log.warn({ err }, 'database warmup failed'));

// ---- security headers --------------------------------------------------
// Helmet sets X-Content-Type-Options, X-Frame-Options, Strict-Transport-Security,
// Referrer-Policy, and CSP defaults. We keep CSP off here because this is a
// JSON API - CSP for the web app belongs in the web server / hosting layer.
await app.register(helmet, {
  contentSecurityPolicy: false,
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
});

// ---- CORS - only the configured web origin, with credentials ----------
await app.register(cors, {
  origin: webOrigin,
  credentials: true,
  methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
  exposedHeaders: ['ETag'],
});

// ---- cookies - signed in prod via SESSION_COOKIE_SECRET? not yet -----
await app.register(cookie);

// ---- global rate limit - a backstop against accidental DOS -----------
// Per-route limits are configured on the auth endpoints themselves.
await app.register(rateLimit, {
  max: 300,
  timeWindow: '1 minute',
  allowList: (req) => req.method === 'OPTIONS',
});

// ---- routes -----------------------------------------------------------
app.get('/health', async () => ({
  ok: true,
  env: env.NODE_ENV,
  google: isGoogleConfigured ? 'configured' : 'not configured',
  email: env.EMAIL_PROVIDER,
}));

await app.register(authRoutes, { prefix: '/api/auth' });
await app.register(testsRoutes, { prefix: '/api/tests' });
await app.register(themesRoutes, { prefix: '/api/themes' });
await app.register(matchesRoutes, { prefix: '/api/matches' });
await app.register(meRoutes, { prefix: '/api/me' });
await app.register(friendsRoutes, { prefix: '/api/friends' });
await app.register(notificationsRoutes, { prefix: '/api/notifications' });
await app.register(duelInvitesRoutes, { prefix: '/api/duel-invites' });

const io = setupMatchRealtime(app.server);
setupUserRealtime(app.server, io);

app.addHook('onClose', async () => {
  await prisma.$disconnect();
});

async function shutdown(signal: NodeJS.Signals) {
  app.log.info({ signal }, 'shutting down API');
  try {
    await app.close();
    process.exit(0);
  } catch (err) {
    app.log.error({ err }, 'API shutdown failed');
    process.exit(1);
  }
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);

async function listenWithFallback(startPort: number) {
  const maxAttempts = env.NODE_ENV === 'development' ? 10 : 1;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const port = startPort + attempt;

    try {
      await app.listen({ port, host: '0.0.0.0' });
      app.log.info(`API listening on http://localhost:${port}`);
      if (port !== startPort) {
        console.log(`[api] port ${startPort} was busy, using ${port} instead`);
      }
      return;
    } catch (err) {
      const isPortInUse =
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code?: string }).code === 'EADDRINUSE';

      if (!isPortInUse || attempt === maxAttempts - 1) {
        app.log.error(err);
        process.exit(1);
      }
    }
  }
}

await listenWithFallback(env.PORT);
