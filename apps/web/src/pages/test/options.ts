/**
 * Test-page-specific options: just the mode list (which adds `zen` and
 * `custom` on top of the shared solo modes) and the code-mode sub-shape.
 * Numeric option lists, ZERO_STATS, formatElapsed, computeConsistency live
 * in `lib/typingMode.ts`.
 */

export type Mode = 'time' | 'words' | 'quote' | 'zen' | 'custom' | 'numbers' | 'code';
export type CodeKind = 'lines' | 'time';

export const MODES: Mode[] = ['time', 'words', 'quote', 'zen', 'numbers', 'code', 'custom'];
