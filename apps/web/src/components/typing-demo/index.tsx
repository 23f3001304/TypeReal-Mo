import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import styles from './styles.module.css';

export interface DemoStats {
  /** Cleaned WPM - (correctChars / 5) per minute. */
  wpm: number;
  /** Raw WPM - includes errors before correction. */
  rawWpm: number;
  /** Accuracy as a percentage 0-100. */
  accuracy: number;
  /** Cumulative error count this run. */
  errors: number;
  /** Seconds since the first keystroke of the current run. */
  elapsedSec: number;
}

interface Props {
  passage: string;
  /** ms between keystrokes (mean). */
  speedMs?: number;
  /** Indices in the passage where the simulated typist mistypes, backspaces, retries. */
  errors?: number[];
  /** Show an opponent cursor. */
  withOpponent?: boolean;
  /** ms between the opponent's keystrokes. Lower = faster. Default 55. */
  opponentSpeedMs?: number;
  /** Live stats fired ~every keystroke. */
  onStats?: (stats: DemoStats) => void;
  /** Fires whenever the opponent's lead (in characters) changes. */
  onOpponentLead?: (lead: number) => void;
}

type CharState = 'untyped' | 'correct' | 'incorrect' | 'extra' | 'opponent';

const DEFAULT_PASSAGE =
  'The instrument hums under your fingers and the words appear, exactly where you put them, without protest or applause.';

export function TypingDemo({
  passage = DEFAULT_PASSAGE,
  speedMs = 70,
  errors = [12, 47, 84],
  withOpponent = false,
  opponentSpeedMs = 55,
  onStats,
  onOpponentLead,
}: Props) {
  const chars = useMemo(() => passage.split(''), [passage]);

  const [state, setState] = useState<CharState[]>(() =>
    chars.map(() => 'untyped' as CharState),
  );
  const [cursor, setCursor] = useState(0);
  const [opponent, setOpponent] = useState(0);
  const [isTyping, setIsTyping] = useState(true);

  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  // Drive the cursor through the passage. Errors trigger a real backspace
  // → erase → retype flow. Live stats fire after every visible change AND
  // on a 200ms wall-clock tick so the time/wpm keep moving during pauses.
  useEffect(() => {
    let i = 0;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let errorCount = 0;
    let startTime: number | null = null;
    // typedCount = visible cursor position; lives outside React state so the
    // 200ms ticker can read it without a re-render.
    let typedCount = 0;

    const emit = () => {
      if (!onStats) return;
      const correctChars = typedCount;
      const elapsedSec = startTime ? (Date.now() - startTime) / 1000 : 0;
      const minutes = Math.max(elapsedSec / 60, 1 / 6000);
      const wpm = Math.round((correctChars / 5) / minutes);
      const rawWpm = Math.round(((correctChars + errorCount) / 5) / minutes);
      const denom = correctChars + errorCount;
      const accuracy = denom > 0 ? (correctChars / denom) * 100 : 100;
      onStats({ wpm, rawWpm, accuracy, errors: errorCount, elapsedSec });
    };

    // wall-clock ticker - keeps the time + wpm moving between keystrokes
    const tick = window.setInterval(() => {
      if (!cancelled) emit();
    }, 200);

    // setTimeout wrapper that respects cancellation
    const wait = (ms: number) =>
      new Promise<void>((resolve, reject) => {
        timer = setTimeout(() => {
          if (cancelled) return reject(new Error('cancelled'));
          resolve();
        }, ms);
      });

    const setCharState = (index: number, value: CharState) => {
      setState((prev) => {
        const next = [...prev];
        next[index] = value;
        return next;
      });
    };

    const run = async () => {
      while (!cancelled) {
        if (!startTime && i === 0) startTime = Date.now();

        if (i >= chars.length) {
          // completion - hold a beat, then reset
          setIsTyping(false);
          try { await wait(2200); } catch { return; }
          i = 0;
          errorCount = 0;
          startTime = null;
          setState(chars.map(() => 'untyped'));
          setCursor(0);
          setOpponent(0);
          setIsTyping(true);
          typedCount = 0;
          emit();
          continue;
        }

        const jitter = (Math.random() - 0.5) * speedMs * 0.8;
        const interKey = Math.max(20, speedMs + jitter);
        try { await wait(interKey); } catch { return; }

        if (errors.includes(i)) {
          // 1. Type the wrong char - goes red.
          setCharState(i, 'incorrect');
          setCursor(i + 1);
          errorCount += 1;
          typedCount = i + 1;
          emit();

          // 2. Hold a beat, realising the mistake.
          try { await wait(220); } catch { return; }

          // 3. Backspace - cursor moves back one cell.
          setCursor(i);
          try { await wait(120); } catch { return; }

          // 4. Erase - the red char disappears.
          setCharState(i, 'untyped');
          try { await wait(80); } catch { return; }

          // 5. Retype correctly - char goes white, cursor advances.
          setCharState(i, 'correct');
          i += 1;
          setCursor(i);
          typedCount = i;
          emit();
        } else {
          setCharState(i, 'correct');
          i += 1;
          setCursor(i);
          typedCount = i;
          emit();
        }
      }
    };

    run();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      clearInterval(tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chars]);

  // Opponent types at its own steady pace (opponentSpeedMs). Both you and
  // opponent start at position 0; the visible lead grows naturally as the
  // opponent's faster cadence pulls ahead. The ticker's counter is held in
  // a ref so the cursor-reset effect below can zero it without restarting
  // the interval.
  const oppRef = useRef(0);
  useEffect(() => {
    if (!withOpponent) return;
    oppRef.current = 0;
    setOpponent(0);
    const interval = window.setInterval(() => {
      if (oppRef.current < chars.length) {
        oppRef.current += 1;
        setOpponent(oppRef.current);
      }
    }, opponentSpeedMs);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [withOpponent, opponentSpeedMs, chars.length]);

  // Reset opponent back to 0 whenever the user's passage loop restarts.
  const lastCursorRef = useRef(cursor);
  useEffect(() => {
    if (!withOpponent) return;
    if (cursor === 0 && lastCursorRef.current !== 0) {
      oppRef.current = 0;
      setOpponent(0);
    }
    lastCursorRef.current = cursor;
  }, [cursor, withOpponent]);

  // Emit the live lead (opponent − your cursor) whenever either side moves.
  useEffect(() => {
    if (!withOpponent || !onOpponentLead) return;
    onOpponentLead(Math.max(0, opponent - cursor));
  }, [opponent, cursor, withOpponent, onOpponentLead]);

  const [caretPos, setCaretPos] = useState<{ left: number; top: number; height: number }>({
    left: 0,
    top: 0,
    height: 26,
  });
  const [oppCaretPos, setOppCaretPos] = useState<{ left: number; top: number; height: number }>({
    left: 0,
    top: 0,
    height: 26,
  });

  // Position the caret. When the cursor sits at chars.length (passage
  // finished), anchor the caret to the RIGHT edge of the last char.
  // Otherwise anchor to the LEFT edge of the upcoming char (so "you|." reads
  // as "I'm about to type the period").
  const positionCaret = (
    index: number,
    setter: (p: { left: number; top: number; height: number }) => void,
  ) => {
    const wrap = wrapRef.current;
    if (!wrap || chars.length === 0) return;
    const wb = wrap.getBoundingClientRect();
    const atEnd = index >= chars.length;
    const targetIdx = atEnd ? chars.length - 1 : index;
    const el = charRefs.current[targetIdx];
    if (!el) return;
    const tb = el.getBoundingClientRect();
    setter({
      left: (atEnd ? tb.right : tb.left) - wb.left,
      top: tb.top - wb.top,
      height: tb.height,
    });
  };

  useLayoutEffect(() => {
    positionCaret(cursor, setCaretPos);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor, chars.length]);

  useLayoutEffect(() => {
    if (!withOpponent) return;
    positionCaret(opponent, setOppCaretPos);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opponent, chars.length, withOpponent]);

  // Overlay opponent-typed-ahead region in opponent color. Chars you've already typed
  // keep their own state (correct/incorrect); chars between your cursor and the opponent's
  // cursor display as "opponent" - they've typed them, you haven't.
  const display: CharState[] = state.map((s, i) => {
    if (withOpponent && i >= cursor && i < opponent && s === 'untyped') return 'opponent';
    return s;
  });

  // Group adjacent non-space chars into "word" spans so wrap only breaks at word boundaries.
  type Group = { type: 'word' | 'space'; start: number; chars: string[] };
  const groups: Group[] = [];
  {
    let cur: Group | null = null;
    chars.forEach((c, i) => {
      if (c === ' ') {
        if (cur) { groups.push(cur); cur = null; }
        groups.push({ type: 'space', start: i, chars: [' '] });
      } else {
        if (!cur) cur = { type: 'word', start: i, chars: [] };
        cur.chars.push(c);
      }
    });
    if (cur) groups.push(cur);
  }

  return (
    <div className={styles.wrap} ref={wrapRef} aria-hidden>
      <div className={styles.passage}>
        {groups.map((g, gi) => (
          <span key={gi} className={g.type === 'space' ? styles.space : styles.word}>
            {g.chars.map((c, ci) => {
              const i = g.start + ci;
              return (
                <span
                  key={i}
                  ref={(el) => { charRefs.current[i] = el; }}
                  data-state={display[i]}
                  className={styles.char}
                >
                  {c === ' ' ? ' ' : c}
                </span>
              );
            })}
          </span>
        ))}
      </div>

      <div
        className={`${styles.caret} ${isTyping ? styles.caretTyping : ''}`}
        style={{
          transform: `translate(${caretPos.left}px, ${caretPos.top}px)`,
          height: caretPos.height,
        }}
      />
      {withOpponent && (
        <div
          className={`${styles.caret} ${styles.caretOpponent}`}
          style={{
            transform: `translate(${oppCaretPos.left}px, ${oppCaretPos.top}px)`,
            height: oppCaretPos.height,
          }}
        >
          <span className={styles.opponentDot} />
        </div>
      )}
    </div>
  );
}
