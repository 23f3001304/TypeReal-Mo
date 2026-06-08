import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/db.js';
import { validateRequest } from '../lib/auth.js';
import { sendCachedJson, sendNotModifiedIfFresh, weakEtag } from '../lib/http-cache.js';
import {
  getGhostBest,
  getTestDetail,
  getTestOverview,
  getTestRevision,
  getTestSummary,
  listUserTests,
  testWhere,
} from '../lib/test-queries.js';

const MODES = ['time', 'words', 'quote', 'zen', 'numbers', 'code', 'custom'] as const;

// JSON-stringified shapes get re-validated when we read them out for the client.
const submissionSchema = z.object({
  mode:           z.enum(MODES),
  modeParams:     z.record(z.string(), z.unknown()).default({}),
  language:       z.string().default('english'),

  wpm:            z.number().nonnegative().max(500),
  rawWpm:         z.number().nonnegative().max(500),
  accuracy:       z.number().min(0).max(100),
  consistency:    z.number().min(0).max(100).default(0),
  charsCorrect:   z.number().int().nonnegative(),
  charsIncorrect: z.number().int().nonnegative(),
  charsExtra:     z.number().int().nonnegative().default(0),
  charsMissed:    z.number().int().nonnegative().default(0),
  errors:         z.number().int().nonnegative(),
  duration:       z.number().positive().max(86400), // 24h sanity cap

  chartData: z.array(
    z.object({
      t:      z.number().int().nonnegative(),
      wpm:    z.number().nonnegative(),
      rawWpm: z.number().nonnegative(),
      errors: z.number().int().nonnegative(),
    }),
  ).default([]),
});

const listQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(200).default(50),
  mode:  z.enum(MODES).optional(),
});

const summaryQuerySchema = z.object({
  mode: z.enum(MODES).optional(),
});

const overviewQuerySchema = z.object({
  recentLimit: z.coerce.number().int().positive().max(20).default(5),
});

const ghostQuerySchema = z.object({
  mode:        z.enum(MODES),
  fingerprint: z.string().min(1).max(96).optional(),
});

function scoreFromCounts(d: {
  charsCorrect: number;
  charsIncorrect: number;
  charsExtra: number;
  duration: number;
}) {
  const typedChars = d.charsCorrect + d.charsIncorrect + d.charsExtra;
  const minutes = Math.max(d.duration, 1) / 60;
  return {
    wpm: Math.round((d.charsCorrect / 5) / minutes),
    rawWpm: Math.round((typedChars / 5) / minutes),
    accuracy: typedChars > 0 ? (d.charsCorrect / typedChars) * 100 : 100,
  };
}

export async function testsRoutes(app: FastifyInstance) {
  // -------------------------------------------------- POST /api/tests
  // Submit a finished test. Logged-in users get it persisted to their
  // history; anonymous get a row tagged with userId=null (later GC'd).
  // Rate-limit per working doc §5: 60/hour per user.
  app.post('/', {
    config: { rateLimit: { max: 60, timeWindow: '1 hour' } },
  }, async (req, reply) => {
    const parsed = submissionSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid submission', issues: parsed.error.flatten() });
    }
    const { user } = await validateRequest(req, reply);
    const d = parsed.data;

    // Sanity floor: tests under 2 seconds are noise (mostly accidental
    // submits or canceled runs). Quietly drop instead of 400-ing so the
    // client doesn't have to special-case it.
    if (d.duration < 2 || d.charsCorrect < 5) {
      return { id: null, skipped: 'too_short' as const };
    }

    const score = scoreFromCounts(d);
    if (score.wpm > 500 || score.rawWpm > 500) {
      return reply.code(400).send({ error: 'Implausible test result' });
    }

    const test = await (prisma as any).test.create({
      data: {
        userId:         user?.id ?? null,
        mode:           d.mode,
        modeParams:     JSON.stringify(d.modeParams),
        language:       d.language,
        wpm:            score.wpm,
        rawWpm:         score.rawWpm,
        accuracy:       score.accuracy,
        consistency:    d.consistency,
        charsCorrect:   d.charsCorrect,
        charsIncorrect: d.charsIncorrect,
        charsExtra:     d.charsExtra,
        charsMissed:    d.charsMissed,
        errors:         d.errors,
        duration:       d.duration,
        chartData:      JSON.stringify(d.chartData),
      },
    });

    return { id: test.id, skipped: null };
  });

  // ------------------------------------------ GET /api/tests/me/summary
  // DB-side aggregate stats for dashboards/history headers. This avoids
  // pulling a page of tests to the browser just to calculate four numbers.
  app.get('/me/summary', async (req, reply) => {
    const { user } = await validateRequest(req, reply);
    if (!user) return reply.code(401).send({ error: 'Sign in required' });

    const q = summaryQuerySchema.safeParse(req.query);
    if (!q.success) {
      return reply.code(400).send({ error: 'Invalid query', issues: q.error.flatten() });
    }

    const where = testWhere(user.id, q.data.mode);
    const revision = await getTestRevision(where);
    const etag = weakEtag([
      'tests/me/summary',
      user.id,
      q.data.mode ?? 'all',
      revision.count,
      revision.latestId ?? null,
      revision.latestCreatedAt?.toISOString() ?? null,
    ]);

    if (sendNotModifiedIfFresh(req, reply, etag, { vary: 'Cookie' })) {
      return reply;
    }

    return sendCachedJson(
      req,
      reply,
      { summary: await getTestSummary(where) },
      { etag, vary: 'Cookie' },
    );
  });

  // ----------------------------------------- GET /api/tests/me/overview
  // One compact read for the dashboard: DB aggregate summary + recent rows.
  app.get('/me/overview', async (req, reply) => {
    const { user } = await validateRequest(req, reply);
    if (!user) return reply.code(401).send({ error: 'Sign in required' });

    const q = overviewQuerySchema.safeParse(req.query);
    if (!q.success) {
      return reply.code(400).send({ error: 'Invalid query', issues: q.error.flatten() });
    }

    const revision = await getTestRevision(testWhere(user.id));
    const etag = weakEtag([
      'tests/me/overview',
      user.id,
      q.data.recentLimit,
      revision.count,
      revision.latestId ?? null,
      revision.latestCreatedAt?.toISOString() ?? null,
    ]);

    if (sendNotModifiedIfFresh(req, reply, etag, { vary: 'Cookie' })) {
      return reply;
    }

    return sendCachedJson(
      req,
      reply,
      await getTestOverview(user.id, q.data.recentLimit),
      { etag, vary: 'Cookie' },
    );
  });

  // ------------------------------------------- GET /api/tests/me/ghost
  // The user's best previous run for a specific mode + params fingerprint.
  // Powers Ghost mode: the client uses duration + typed chars to replay
  // a steady cursor against a freshly-generated passage of the same shape.
  //
  // No anti-cheat / consistency check here. Ghost is solo, the data is
  // the user's own, and lying to yourself isn't a leaderboard concern.
  app.get('/me/ghost', async (req, reply) => {
    const { user } = await validateRequest(req, reply);
    if (!user) return reply.code(401).send({ error: 'Sign in required' });

    const q = ghostQuerySchema.safeParse(req.query);
    if (!q.success) {
      return reply.code(400).send({ error: 'Invalid query', issues: q.error.flatten() });
    }

    const ghost = await getGhostBest(user.id, q.data.mode, q.data.fingerprint ?? null);
    if (!ghost) return { ghost: null };

    return {
      ghost: {
        id:           ghost.id,
        mode:         ghost.mode,
        modeParams:   ghost.modeParams,
        wpm:          ghost.wpm,
        rawWpm:       ghost.rawWpm,
        accuracy:     ghost.accuracy,
        duration:     ghost.duration,
        charsCorrect: ghost.charsCorrect,
        charsTyped:   ghost.charsCorrect + ghost.charsIncorrect,
        chartData:    ghost.chartData,
        createdAt:    ghost.createdAt,
      },
    };
  });

  // -------------------------------------------------- GET /api/tests/me
  // Logged-in user's history. Returns 401 for anonymous.
  app.get('/me', async (req, reply) => {
    const { user } = await validateRequest(req, reply);
    if (!user) return reply.code(401).send({ error: 'Sign in required' });

    const q = listQuerySchema.safeParse(req.query);
    if (!q.success) {
      return reply.code(400).send({ error: 'Invalid query', issues: q.error.flatten() });
    }
    const where = testWhere(user.id, q.data.mode);

    const revision = await getTestRevision(where);
    const etag = weakEtag([
      'tests/me',
      user.id,
      q.data.limit,
      q.data.mode ?? 'all',
      revision.count,
      revision.latestId ?? null,
      revision.latestCreatedAt?.toISOString() ?? null,
    ]);
    if (sendNotModifiedIfFresh(req, reply, etag, { vary: 'Cookie' })) {
      return reply;
    }

    return sendCachedJson(
      req,
      reply,
      { tests: await listUserTests(where, q.data.limit) },
      { etag, vary: 'Cookie' },
    );
  });

  // -------------------------------------------------- GET /api/tests/:id
  // Single test by id. Public so share URLs work.
  app.get('/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!id || id.length < 5) {
      return reply.code(400).send({ error: 'Bad id' });
    }
    const test = await getTestDetail(id);
    if (!test) return reply.code(404).send({ error: 'Not found' });
    return sendCachedJson(
      req,
      reply,
      { test },
      { cacheControl: 'public, no-cache' },
    );
  });
}
