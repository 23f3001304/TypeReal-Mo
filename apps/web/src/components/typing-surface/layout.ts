/**
 * Layout helpers for the typing surface.
 *
 *  - `buildLines`: group the passage into LINES of TOKENS (words / spaces /
 *    newline markers). Words stay nowrap; spaces are separate inline siblings
 *    so `text-align: justify` actually has whitespace to stretch.
 *  - `getTranslateY`: read the current Y translate off a transformed element,
 *    so we can resolve content-space coordinates after auto-scroll.
 */

export type WordTok = { type: 'word'; start: number; chars: string[] };
export type SpaceTok = { type: 'space'; idx: number };
export type Token = WordTok | SpaceTok;
export type Line = { tokens: Token[]; lineBreakIdx: number | null };

export function buildLines(chars: readonly string[]): Line[] {
  const lines: Line[] = [{ tokens: [], lineBreakIdx: null }];
  let curWord: WordTok | null = null;

  const flushWord = () => {
    if (curWord) {
      lines[lines.length - 1]!.tokens.push(curWord);
      curWord = null;
    }
  };

  chars.forEach((c, i) => {
    if (c === '\n') {
      flushWord();
      lines[lines.length - 1]!.lineBreakIdx = i;
      lines.push({ tokens: [], lineBreakIdx: null });
      return;
    }
    if (c === ' ') {
      flushWord();
      lines[lines.length - 1]!.tokens.push({ type: 'space', idx: i });
      return;
    }
    if (!curWord) curWord = { type: 'word', start: i, chars: [] };
    curWord.chars.push(c);
  });
  flushWord();
  return lines;
}

export function getTranslateY(el: HTMLElement): number {
  const transform = getComputedStyle(el).transform;
  if (!transform || transform === 'none') return 0;

  if (typeof DOMMatrixReadOnly !== 'undefined') {
    try {
      return new DOMMatrixReadOnly(transform).m42;
    } catch {
      return 0;
    }
  }

  const match = transform.match(/^matrix\((.+)\)$/);
  if (!match) return 0;
  const parts = match[1].split(',').map((p) => Number(p.trim()));
  return Number.isFinite(parts[5]) ? parts[5] : 0;
}
