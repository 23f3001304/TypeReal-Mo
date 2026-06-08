/**
 * Ghost-mode helpers. Client-side only.
 *
 * Ghost mode supports two replay styles:
 *
 * - steady: a smooth clock-based run from start to finish.
 * - snapshot: follows the saved run's per-second stroke snapshots.
 */
import type { GhostRun, TestMode, TestTick } from './api';

export type GhostReplayMode = 'steady' | 'snapshot';

export interface GhostTrailPoint {
  t: number;
  chars: number;
}

/**
 * Stable fingerprint for a mode's "shape". Two tests with the same
 * fingerprint are racing the same setup, so they can ghost each other.
 *
 * Must mirror `modeFingerprint()` in `apps/api/src/lib/test-queries.ts`.
 */
export function modeFingerprint(
  mode: TestMode,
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

/**
 * Where the ghost's cursor sits in the live passage at `elapsedSec`.
 *
 * Fixed-end modes pass the current passage length so the ghost reaches
 * the end at its saved finish time. Time mode passes the old typed-char
 * count so the ghost replays only the distance covered before the timer
 * ended. This is a steady clock-based pace, so it cannot freeze because
 * of chart snapshot gaps.
 */
export function ghostCursorAt(
  ghost: Pick<GhostRun, 'duration'>,
  targetLength: number,
  elapsedSec: number,
): number {
  if (targetLength <= 0) return 0;
  if (elapsedSec <= 0) return 0;

  const finishAt = Math.max(0.001, ghost.duration);
  if (elapsedSec >= finishAt) {
    return Math.round(targetLength);
  }

  const ratio = elapsedSec / finishAt;
  return Math.min(targetLength, Math.round(ratio * targetLength));
}

/**
 * Rebuild the previous run's per-second cursor trail from chart snapshots.
 * This intentionally preserves the old follow-my-strokes feel.
 */
export function buildGhostSnapshotTrail(ghost: GhostRun): GhostTrailPoint[] {
  const ticks: TestTick[] = ghost.chartData ?? [];
  const finalChars = Math.max(0, ghost.charsTyped);
  const points: GhostTrailPoint[] = [{ t: 0, chars: 0 }];
  const seenSeconds = new Set<number>();

  for (const tick of ticks) {
    if (seenSeconds.has(tick.t)) continue;
    seenSeconds.add(tick.t);

    const t = Math.max(0, tick.t);
    const chars = Math.max(0, (tick.rawWpm * 5 * t) / 60);
    points.push({
      t,
      chars: finalChars > 0 ? Math.min(chars, finalChars) : chars,
    });
  }

  const finishAt = Math.max(ghost.duration, points.at(-1)?.t ?? 0);
  points.push({
    t: finishAt,
    chars: finalChars || points.at(-1)?.chars || 0,
  });

  return normaliseTrail(points);
}

export function ghostSnapshotCursorAt(
  trail: GhostTrailPoint[],
  recordedTotalChars: number,
  targetLength: number,
  elapsedSec: number,
): number {
  if (!trail.length || targetLength <= 0) return 0;
  if (elapsedSec <= 0) return 0;

  const last = trail[trail.length - 1]!;
  if (elapsedSec >= last.t) return Math.round(targetLength);

  const highIndex = trail.findIndex((point) => point.t >= elapsedSec);
  const high = trail[highIndex] ?? last;
  const low = trail[Math.max(0, highIndex - 1)] ?? trail[0]!;
  const span = Math.max(0.001, high.t - low.t);
  const fraction = Math.max(0, Math.min(1, (elapsedSec - low.t) / span));
  const recordedChars = low.chars + (high.chars - low.chars) * fraction;

  const total = recordedTotalChars > 0 ? recordedTotalChars : last.chars;
  const ratio = total > 0 ? recordedChars / total : 0;
  return Math.min(targetLength, Math.round(ratio * targetLength));
}

function normaliseTrail(points: GhostTrailPoint[]) {
  const sorted = [...points].sort((a, b) => a.t - b.t);
  const out: GhostTrailPoint[] = [];
  let maxChars = 0;

  for (const point of sorted) {
    maxChars = Math.max(maxChars, point.chars);
    const next = { t: point.t, chars: maxChars };
    const last = out.at(-1);
    if (last && Math.abs(last.t - next.t) < 0.001) {
      last.chars = Math.max(last.chars, next.chars);
    } else {
      out.push(next);
    }
  }

  return out;
}
