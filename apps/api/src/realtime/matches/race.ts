import { prisma } from '../../lib/db.js';
import type { MatchNamespace, MatchRuntime, PlayerRuntime } from './types.js';
import {
  clearIdleTimer,
  emitState,
  markMatchActivity,
  resultFor,
  results,
  winner,
} from './state.js';

export async function runCountdown(
  nsp: MatchNamespace,
  runtime: MatchRuntime,
) {
  for (const secondsRemaining of [3, 2, 1]) {
    if (runtime.status !== 'WAITING' || !runtime.countdownStarted) return;
    nsp.to(runtime.roomName).emit('match:countdown', { secondsRemaining });
    await delay(1000);
  }

  if (runtime.status !== 'WAITING' || !runtime.countdownStarted) return;

  const startedAt = new Date();
  runtime.status = 'ACTIVE';
  runtime.startedAt = startedAt.getTime();
  markMatchActivity(nsp, runtime, { persist: true });
  await (prisma as any).match.update({
    where: { id: runtime.matchId },
    data: { status: 'ACTIVE', startedAt },
  }).catch(() => undefined);

  nsp.to(runtime.roomName).emit('match:start', {
    startedAt: startedAt.toISOString(),
    passage: runtime.passage,
  });
  await emitState(nsp, runtime);
}

export function applyKeystroke(runtime: MatchRuntime, player: PlayerRuntime, key: string) {
  const now = runtime.startedAt ? Date.now() - runtime.startedAt : 0;
  const normalisedKey = key === 'Enter' ? '\n' : key;

  if (normalisedKey === 'Backspace') {
    if (player.cursorIndex === 0) return;
    const prevIdx = player.cursorIndex - 1;
    if (player.charStates[prevIdx] === 'correct') {
      player.correctCount = Math.max(0, player.correctCount - 1);
    }
    player.charStates[prevIdx] = 'untyped';
    player.cursorIndex = prevIdx;
    player.keystrokes.push({ k: 'Backspace', t: now, c: true });
    return;
  }

  if (normalisedKey.length !== 1 || player.cursorIndex >= runtime.passage.length) return;

  const expected = runtime.passage[player.cursorIndex];
  const correct = normalisedKey === expected;
  player.charStates[player.cursorIndex] = correct ? 'correct' : 'incorrect';
  player.cursorIndex += 1;
  player.typedCount += 1;
  if (correct) player.correctCount += 1;
  else player.errorCount += 1;
  player.keystrokes.push({ k: normalisedKey, t: now, c: correct });
}

export async function finishPlayer(
  nsp: MatchNamespace,
  runtime: MatchRuntime,
  player: PlayerRuntime,
) {
  if (player.finished) return;
  player.finished = true;
  player.finishedAt = Date.now();
  player.result = resultFor(runtime, player);

  const chart = buildChartFromKeystrokes(
    player.keystrokes,
    runtime.passage,
    player.result.time,
  );

  await (prisma as any).test.create({
    data: {
      userId: player.userId,
      matchId: runtime.matchId,
      mode: runtime.mode,
      modeParams: JSON.stringify(runtime.modeParams),
      language: 'english',
      wpm: player.result.wpm,
      rawWpm: player.result.rawWpm,
      accuracy: player.result.accuracy,
      consistency: 0,
      charsCorrect: player.correctCount,
      charsIncorrect: Math.max(0, player.typedCount - player.correctCount),
      errors: player.errorCount,
      duration: player.result.time,
      chartData: JSON.stringify(chart),
    },
  }).catch(() => undefined);

  await emitState(nsp, runtime);
  nsp.to(runtime.roomName).emit('match:opponent_finish', player.result);

  const players = [...runtime.players.values()];
  if (players.length === 2 && players.every((p) => p.finished)) {
    runtime.status = 'FINISHED';
    clearIdleTimer(runtime);
    await (prisma as any).match.update({
      where: { id: runtime.matchId },
      data: { status: 'FINISHED', finishedAt: new Date() },
    }).catch(() => undefined);
    nsp.to(runtime.roomName).emit('match:end', {
      winner: winner(runtime),
      results: results(runtime),
      flaggedPlayers: [],
    });
  }
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildChartFromKeystrokes(
  keystrokes: { k: string; t: number; c: boolean }[],
  passage: string,
  durationSec: number,
) {
  type CharS = 'untyped' | 'correct' | 'incorrect';
  const charStates: CharS[] = Array.from({ length: passage.length }, () => 'untyped');
  let cursor = 0;
  let correct = 0;
  let errs = 0;
  let typed = 0;

  const out: { t: number; wpm: number; rawWpm: number; errors: number }[] = [];
  const totalSeconds = Math.max(1, Math.ceil(durationSec));
  let ki = 0;

  for (let sec = 1; sec <= totalSeconds; sec += 1) {
    const cutoffMs = sec * 1000;
    while (ki < keystrokes.length && keystrokes[ki]!.t <= cutoffMs) {
      const event = keystrokes[ki]!;
      const key = event.k === 'Enter' ? '\n' : event.k;
      ki += 1;

      if (key === 'Backspace') {
        if (cursor === 0) continue;
        cursor -= 1;
        if (charStates[cursor] === 'correct') correct = Math.max(0, correct - 1);
        charStates[cursor] = 'untyped';
        continue;
      }

      if (key.length !== 1 || cursor >= passage.length) continue;
      const isCorrect = key === passage[cursor];
      charStates[cursor] = isCorrect ? 'correct' : 'incorrect';
      cursor += 1;
      typed += 1;
      if (isCorrect) correct += 1;
      else errs += 1;
    }

    const minutes = sec / 60;
    out.push({
      t: sec,
      wpm: Math.round((correct / 5) / minutes),
      rawWpm: Math.round((typed / 5) / minutes),
      errors: errs,
    });
  }

  return out;
}
