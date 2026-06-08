/**
 * TypingEngine — the pure state machine behind the typing surface.
 *
 * Holds the per-character state (correct / incorrect / untyped), the cursor,
 * the running stat counters, and the per-second tick history. It owns no DOM
 * and no React state; the component subscribes via `getLiveStats()` and
 * `subscribe()`.
 *
 * Why a class instead of refs-in-a-component: the typing-surface previously
 * tracked ~8 mutable refs alongside React state in order to keep WPM honest
 * during fast typing. Pulling that bookkeeping into one object collapses the
 * accidental complexity into one place that's easy to read and reason about.
 */

export type CharState = 'untyped' | 'correct' | 'incorrect';

export interface Tick {
  /** Second mark (1, 2, 3, ...) */
  t: number;
  wpm: number;
  rawWpm: number;
  /** Cumulative errors at the end of this second. */
  errors: number;
}

export interface LiveStats {
  wpm: number;
  rawWpm: number;
  accuracy: number;
  errors: number;
  elapsedSec: number;
  /** Current cursor/progress position after backspaces. */
  charsTyped: number;
  /** Total accepted character keypresses, excluding backspaces. */
  rawCharsTyped: number;
  charsCorrect: number;
  /** Per-second snapshot history. Grows as the test runs. */
  ticks: Tick[];
}

/** Result of feeding a single key into the engine. */
export interface KeyOutcome {
  /** True if anything changed (used to decide whether to emit). */
  changed: boolean;
  /** True if the user just finished the passage on this keystroke. */
  finished: boolean;
  /** True if the engine reset itself (Tab). */
  restarted: boolean;
  /** What the engine wants the surface to forward via `onKey`, or null. */
  forwardKey: string | null;
}

export class TypingEngine {
  private chars: string[];
  private state: CharState[];
  private cursor = 0;
  private correctCount = 0;
  private typedCount = 0;
  private errorCount = 0;
  private startTime: number | null = null;
  private done = false;
  private ticks: Tick[] = [];
  private lastSampledSec = 0;

  constructor(passage: string) {
    this.chars = passage.split('');
    this.state = this.chars.map(() => 'untyped');
  }

  /** Replace the passage and clear all state. */
  load(passage: string): void {
    this.chars = passage.split('');
    this.state = this.chars.map(() => 'untyped');
    this.reset();
  }

  /** Clear runtime state without changing the passage. */
  reset(): void {
    this.state = this.chars.map(() => 'untyped');
    this.cursor = 0;
    this.correctCount = 0;
    this.typedCount = 0;
    this.errorCount = 0;
    this.startTime = null;
    this.done = false;
    this.ticks = [];
    this.lastSampledSec = 0;
  }

  getCharStates(): readonly CharState[] {
    return this.state;
  }

  getCursor(): number {
    return this.cursor;
  }

  getCharCount(): number {
    return this.chars.length;
  }

  isDone(): boolean {
    return this.done;
  }

  hasStarted(): boolean {
    return this.startTime !== null;
  }

  /**
   * Compute the latest stats. Recomputed every call so that when the user
   * stops typing, WPM naturally drops (correct chars stay the same, time
   * keeps growing). Denominator is floored at 1 second so the first
   * keystroke doesn't read 1200 wpm.
   */
  getLiveStats(): LiveStats {
    const elapsedSec = this.startTime ? (Date.now() - this.startTime) / 1000 : 0;
    const minutes = Math.max(elapsedSec, 1) / 60;
    const correct = this.correctCount;
    const typed = this.typedCount;
    const errs = this.errorCount;
    const wpm = Math.round(correct / 5 / minutes);
    const rawWpm = Math.round(typed / 5 / minutes);
    const accuracy = typed > 0 ? (correct / typed) * 100 : 100;

    const second = Math.floor(elapsedSec);
    if (second > this.lastSampledSec && second > 0) {
      this.ticks.push({ t: second, wpm, rawWpm, errors: errs });
      this.lastSampledSec = second;
    }

    return {
      wpm,
      rawWpm,
      accuracy,
      errors: errs,
      elapsedSec,
      charsTyped: this.cursor,
      rawCharsTyped: typed,
      charsCorrect: correct,
      ticks: this.ticks,
    };
  }

  /**
   * Feed one keyboard event into the engine. Caller is responsible for
   * filtering modifier-only events; the engine handles Tab/Backspace/typed
   * characters and ignores everything else.
   */
  handleKey(e: KeyboardEvent, allowRestart: boolean): KeyOutcome {
    if (e.key === 'Tab' && allowRestart) {
      this.reset();
      return { changed: true, finished: false, restarted: true, forwardKey: null };
    }

    if (this.done) return noop();
    if (e.ctrlKey || e.metaKey || e.altKey) return noop();
    if (e.isComposing) return noop();

    if (e.key === 'Backspace') {
      return this.backspace();
    }

    const typedChar = e.key === 'Enter' ? '\n' : e.key;
    if (typedChar.length !== 1) return noop();

    return this.typeChar(typedChar);
  }

  private backspace(): KeyOutcome {
    if (this.cursor === 0) return noop();
    const prevIdx = this.cursor - 1;
    if (this.state[prevIdx] === 'correct') {
      this.correctCount = Math.max(0, this.correctCount - 1);
    }
    // Errors are cumulative — backspacing does not undo them.
    this.state = withChanged(this.state, prevIdx, 'untyped');
    this.cursor = prevIdx;
    return { changed: true, finished: false, restarted: false, forwardKey: 'Backspace' };
  }

  private typeChar(ch: string): KeyOutcome {
    const expected = this.chars[this.cursor];
    if (expected === undefined) return noop();

    if (this.startTime === null) this.startTime = Date.now();

    const correct = ch === expected;
    this.typedCount += 1;
    if (correct) this.correctCount += 1;
    else this.errorCount += 1;

    this.state = withChanged(this.state, this.cursor, correct ? 'correct' : 'incorrect');
    this.cursor += 1;

    const finished = this.cursor >= this.chars.length;
    if (finished) this.done = true;

    return { changed: true, finished, restarted: false, forwardKey: ch };
  }
}

function noop(): KeyOutcome {
  return { changed: false, finished: false, restarted: false, forwardKey: null };
}

function withChanged<T>(arr: readonly T[], idx: number, value: T): T[] {
  const out = arr.slice();
  out[idx] = value;
  return out;
}
