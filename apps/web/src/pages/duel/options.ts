import {
  WORD_DIFFICULTIES,
  readStoredWordDifficulty,
  isPassageDifficulty,
  type PassageDifficulty,
} from '../../lib/wordDifficulty';
import type { CodeLang, DuelMode, QuoteLength } from './types';

export { WORD_DIFFICULTIES };

export const DUEL_MODES: DuelMode[] = ['words', 'quote', 'numbers', 'code'];
export const WORD_COUNTS = [10, 25, 50, 100] as const;
export const NUMBER_COUNTS = [10, 25, 50] as const;
export const QUOTE_LENGTHS: QuoteLength[] = ['short', 'medium', 'long'];
export const CODE_LANGS: CodeLang[] = ['javascript', 'python', 'rust', 'go'];
export const CODE_LINE_COUNTS = [5, 10, 20] as const;

export function defaultParams(mode: DuelMode): Record<string, unknown> {
  if (mode === 'quote') return { length: 'medium' };
  if (mode === 'numbers') return { count: 25 };
  if (mode === 'code') return { lang: 'javascript', lines: 10 };
  return { count: 25, difficulty: readStoredWordDifficulty() };
}

export function normaliseParams(mode: DuelMode, params: Record<string, unknown>) {
  if (mode === 'quote') {
    return {
      length: QUOTE_LENGTHS.includes(params.length as QuoteLength)
        ? params.length as QuoteLength
        : 'medium',
    };
  }
  if (mode === 'numbers') {
    return { count: numberFrom(params.count, 25) };
  }
  if (mode === 'code') {
    return {
      lang: CODE_LANGS.includes(params.lang as CodeLang)
        ? params.lang as CodeLang
        : 'javascript',
      lines: numberFrom(params.lines ?? params.count, 10),
    };
  }
  return {
    count: numberFrom(params.count, 25),
    difficulty: isPassageDifficulty(params.difficulty)
      ? params.difficulty as PassageDifficulty
      : 'medium',
  };
}

function numberFrom(value: unknown, fallback: number) {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}
