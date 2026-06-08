import { prisma } from './db.js';

export interface TestWhere {
  userId: string;
  mode?: string;
}

export interface TestSummary {
  bestWpm: number;
  avgWpm: number;
  bestAcc: number;
  bestWpmAcc: number;
  totalTests: number;
  totalSec: number;
}

const TEST_LIST_SELECT = {
  id: true,
  mode: true,
  modeParams: true,
  language: true,
  wpm: true,
  rawWpm: true,
  accuracy: true,
  consistency: true,
  charsCorrect: true,
  charsIncorrect: true,
  charsExtra: true,
  charsMissed: true,
  errors: true,
  duration: true,
  createdAt: true,
};

const TEST_DETAIL_SELECT = {
  ...TEST_LIST_SELECT,
  userId: true,
  chartData: true,
};

function round1(value: number) {
  return Math.round(value * 10) / 10;
}

function parseJsonObject(value: string) {
  try {
    return JSON.parse(value) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function parseJsonArray(value: string) {
  try {
    return JSON.parse(value) as unknown[];
  } catch {
    return [];
  }
}

export function testWhere(userId: string, mode?: string): TestWhere {
  return mode ? { userId, mode } : { userId };
}

export function serialiseTestListItem(t: {
  id: string;
  mode: string;
  modeParams: string;
  language: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  charsCorrect: number;
  charsIncorrect: number;
  charsExtra: number;
  charsMissed: number;
  errors: number;
  duration: number;
  createdAt: Date;
}) {
  return {
    id:             t.id,
    mode:           t.mode,
    modeParams:     parseJsonObject(t.modeParams),
    language:       t.language,
    wpm:            t.wpm,
    rawWpm:         t.rawWpm,
    accuracy:       t.accuracy,
    consistency:    t.consistency,
    charsCorrect:   t.charsCorrect,
    charsIncorrect: t.charsIncorrect,
    charsExtra:     t.charsExtra,
    charsMissed:    t.charsMissed,
    errors:         t.errors,
    duration:       t.duration,
    createdAt:      t.createdAt.toISOString(),
  };
}

export function serialiseTestDetail(t: Parameters<typeof serialiseTestListItem>[0] & {
  chartData: string;
}) {
  return {
    ...serialiseTestListItem(t),
    chartData: parseJsonArray(t.chartData),
  };
}

export async function getTestRevision(where: TestWhere) {
  const [count, latest] = await (prisma as any).$transaction([
    (prisma as any).test.count({ where }),
    (prisma as any).test.findFirst({
      where,
      orderBy: { createdAt: 'desc' },
      select: { id: true, createdAt: true },
    }),
  ]);

  return {
    count: count as number,
    latestId: latest?.id as string | null | undefined,
    latestCreatedAt: latest?.createdAt as Date | null | undefined,
  };
}

export async function listUserTests(where: TestWhere, limit: number) {
  const rows = await (prisma as any).test.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: limit,
    select: TEST_LIST_SELECT,
  });

  return rows.map(serialiseTestListItem);
}

export async function getTestDetail(id: string) {
  const test = await (prisma as any).test.findUnique({
    where: { id },
    select: TEST_DETAIL_SELECT,
  });

  return test ? serialiseTestDetail(test) : null;
}

export async function getTestSummary(where: TestWhere): Promise<TestSummary> {
  const [stats, bestWpmTest] = await (prisma as any).$transaction([
    (prisma as any).test.aggregate({
      where,
      _count: { _all: true },
      _avg: { wpm: true },
      _max: { accuracy: true },
      _sum: { duration: true },
    }),
    (prisma as any).test.findFirst({
      where,
      orderBy: [
        { wpm: 'desc' },
        { accuracy: 'desc' },
        { createdAt: 'desc' },
      ],
      select: { wpm: true, accuracy: true },
    }),
  ]);

  const totalTests = stats._count._all as number;
  if (totalTests === 0) {
    return {
      bestWpm: 0,
      avgWpm: 0,
      bestAcc: 0,
      bestWpmAcc: 0,
      totalTests: 0,
      totalSec: 0,
    };
  }

  return {
    bestWpm: Math.round(bestWpmTest?.wpm ?? 0),
    avgWpm: Math.round(stats._avg.wpm ?? 0),
    bestAcc: round1(stats._max.accuracy ?? 0),
    bestWpmAcc: round1(bestWpmTest?.accuracy ?? 0),
    totalTests,
    totalSec: Math.round(stats._sum.duration ?? 0),
  };
}

/**
 * Best previous run for a given mode (and matching mode-key fingerprint).
 * Used by Ghost mode: returns the best exact-setup row so the client can
 * replay a steady cursor pace against the freshly-generated passage.
 *
 * Candidate pool is GLOBAL across the user's history: solo tests AND
 * duel finishes are both eligible. Duels save chartData (built from the
 * server's keystroke log) so the ghost can pace them too. Legacy duel
 * rows that pre-date chartData still work because replay is based on
 * duration and total typed chars, not snapshot shape.
 *
 * Anti-cheat is intentionally NOT run on the returned row: ghost mode
 * is solo and the data is the user's own; an exaggerated past test
 * would only hurt themselves.
 */
export async function getGhostBest(
  userId: string,
  mode: string,
  fingerprint: string | null,
) {
  // We over-fetch the top WPM rows and filter by fingerprint in JS so the
  // composite mode-params match is exact (Prisma can't query inside a JSON
  // string column without raw SQL on Postgres+SQLite-agnostic code).
  //
  // A loose accuracy floor (75%) and a generous cap (200) maximises the
  // chance of finding a fingerprint match while still keeping the response
  // bounded for power users with thousands of tests.
  const rows = await (prisma as any).test.findMany({
    where: {
      userId,
      mode,
      accuracy: { gte: 75 },           // floor - sub-75% runs aren't a useful pace
      duration: { gte: 3 },            // very short tests are noise
    },
    orderBy: [
      { wpm: 'desc' },
      { accuracy: 'desc' },
      { createdAt: 'desc' },
    ],
    take: 200,
    select: TEST_DETAIL_SELECT,
  });

  for (const row of rows) {
    if (!fingerprint) continue;
    if (modeFingerprint(mode, parseJsonObject(row.modeParams)) === fingerprint) {
      return serialiseTestDetail(row);
    }
  }

  // No exact fingerprint match. Ghost mode should stay empty instead of
  // racing a run with different duration/count/difficulty/language.
  return null;
}

/**
 * Builds a stable fingerprint key for a mode's "shape": the params that
 * meaningfully change what the user is typing. Two tests with the same
 * fingerprint are racing the same setup.
 */
export function modeFingerprint(
  mode: string,
  modeParams: Record<string, unknown>,
): string {
  if (mode === 'words') {
    return `words:${modeParams.count ?? 25}:${modeParams.difficulty ?? 'medium'}`;
  }
  if (mode === 'time') {
    return `time:${modeParams.duration ?? 60}:${modeParams.difficulty ?? 'medium'}`;
  }
  if (mode === 'quote') {
    return `quote:${modeParams.length ?? 'medium'}`;
  }
  if (mode === 'numbers') {
    return `numbers:${modeParams.count ?? 25}`;
  }
  if (mode === 'code') {
    return `code:${modeParams.lang ?? 'javascript'}:${modeParams.kind ?? 'lines'}:${modeParams.lines ?? modeParams.count ?? 10}:${modeParams.duration ?? ''}`;
  }
  if (mode === 'custom') {
    return `custom:${modeParams.length ?? 0}`;
  }
  return `${mode}:default`;
}

export async function getTestOverview(userId: string, recentLimit: number) {
  const where = testWhere(userId);
  const [summary, recent] = await Promise.all([
    getTestSummary(where),
    listUserTests(where, recentLimit),
  ]);

  return { summary, recent };
}
