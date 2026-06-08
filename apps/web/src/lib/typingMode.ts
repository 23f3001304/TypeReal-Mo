/**
 * Shared building blocks for the typing pages (Test / Ghost / Race / Duel).
 *
 * Holds the option lists (durations, word counts, etc), passage generation
 * dispatch by mode, mode-param payload construction for the API, and a few
 * small format helpers. Pages stay focused on UI; everything mode-related
 * lives here so the three pages don't drift apart.
 */

import { pickPassage, pickQuote, pickNumbers, pickCodeLines, type CodeLang, type QuoteLength } from './words';
import type { PassageDifficulty } from './wordDifficulty';
import type { LiveStats, Tick } from '../components/typing-surface';

/** Modes shared across Ghost / Race / Friend-best pages (no zen / custom). */
export type SoloMode = 'time' | 'words' | 'quote' | 'numbers' | 'code';

export const SOLO_MODES: SoloMode[] = ['time', 'words', 'quote', 'numbers', 'code'];

export const TIME_DURATIONS    = [15, 30, 60, 120]   as const;
export const WORD_COUNTS       = [10, 25, 50, 100]   as const;
export const NUMBER_COUNTS     = [10, 25, 50]        as const;
export const CODE_LINE_COUNTS  = [5, 10, 20]         as const;
export const CODE_DURATIONS    = [30, 60, 120]       as const;
export const QUOTE_LENGTHS:   QuoteLength[] = ['short', 'medium', 'long', 'thicc'];
export const CODE_LANGS:      CodeLang[]    = ['javascript', 'python', 'rust', 'go'];

/** How many words to pre-generate for time modes (enough that nobody runs out). */
export const TIME_MODE_WORDS = 500;

export const ZERO_STATS: LiveStats = {
  wpm: 0,
  rawWpm: 0,
  accuracy: 100,
  errors: 0,
  elapsedSec: 0,
  charsTyped: 0,
  rawCharsTyped: 0,
  charsCorrect: 0,
  ticks: [],
};

/** A snapshot of every parameter the typing pages care about. */
export interface ModeParams {
  duration: number;
  wordCount: number;
  difficulty: PassageDifficulty;
  numberCount: number;
  quoteLength: QuoteLength;
  codeLang: CodeLang;
  codeLines: number;
}

export const DEFAULT_MODE_PARAMS: Omit<ModeParams, 'difficulty'> = {
  duration: 60,
  wordCount: 25,
  numberCount: 25,
  quoteLength: 'medium',
  codeLang: 'javascript',
  codeLines: 10,
};

/** Build the passage for a (mode, params) pair. */
export function passageFor(mode: SoloMode, p: ModeParams): string {
  switch (mode) {
    case 'words':   return pickPassage(p.wordCount, p.difficulty);
    case 'time':    return pickPassage(TIME_MODE_WORDS, p.difficulty);
    case 'quote':   return pickQuote(p.quoteLength);
    case 'numbers': return pickNumbers(p.numberCount);
    case 'code':    return pickCodeLines(p.codeLang, p.codeLines);
  }
}

/** Build the API mode-params payload from the active mode + params. */
export function apiModeParams(mode: SoloMode, p: ModeParams): Record<string, unknown> {
  switch (mode) {
    case 'time':    return { duration: p.duration, difficulty: p.difficulty };
    case 'words':   return { count: p.wordCount, difficulty: p.difficulty };
    case 'quote':   return { length: p.quoteLength };
    case 'numbers': return { count: p.numberCount };
    case 'code':    return { lang: p.codeLang, kind: 'lines', lines: p.codeLines };
  }
}

export function formatElapsed(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function formatGap(charDelta: number): string {
  if (charDelta === 0) return 'level';
  return `${charDelta > 0 ? '+' : ''}${charDelta} chars`;
}

/**
 * Typing-rhythm consistency, 0–100. Standard deviation of per-second WPM
 * normalised by the mean. Sub-3-tick runs return 0 (too few samples).
 */
export function computeConsistency(ticks: readonly Pick<Tick, 'wpm'>[]): number {
  if (ticks.length < 3) return 0;
  const values = ticks.map((t) => t.wpm);
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  if (mean <= 0) return 0;
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
  const ratio = Math.sqrt(variance) / mean;
  return Math.max(0, Math.min(100, (1 - ratio) * 100));
}

export function recalculateStatsAtElapsed(stats: LiveStats, elapsedSec: number): LiveStats {
  const minutes = Math.max(elapsedSec, 1) / 60;
  return {
    ...stats,
    elapsedSec,
    wpm: Math.round((stats.charsCorrect / 5) / minutes),
    rawWpm: Math.round((stats.rawCharsTyped / 5) / minutes),
    accuracy: stats.rawCharsTyped > 0
      ? (stats.charsCorrect / stats.rawCharsTyped) * 100
      : 100,
  };
}
