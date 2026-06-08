export const WORD_DIFFICULTIES = ['easy', 'medium', 'hard', 'expert', 'mixed'] as const;
export type PassageDifficulty = (typeof WORD_DIFFICULTIES)[number];
export type WordDifficulty = Exclude<PassageDifficulty, 'mixed'>;

export const WORD_DIFFICULTY_STORAGE_KEY = 'tr_word_difficulty';

export function isPassageDifficulty(value: unknown): value is PassageDifficulty {
  return typeof value === 'string' &&
    (WORD_DIFFICULTIES as readonly string[]).includes(value);
}

export function readStoredWordDifficulty(): PassageDifficulty {
  if (typeof window === 'undefined') return 'medium';
  const raw = localStorage.getItem(WORD_DIFFICULTY_STORAGE_KEY);
  return isPassageDifficulty(raw) ? raw : 'medium';
}
