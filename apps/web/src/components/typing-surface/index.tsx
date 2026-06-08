import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { TypingEngine, type CharState, type LiveStats } from './engine';
import { buildLines, getTranslateY, type Line } from './layout';
import styles from './styles.module.css';

export type { LiveStats, Tick } from './engine';

interface Props {
  passage: string;
  /** Fires every keystroke + on a 200ms wall-clock tick so the clock keeps ticking. */
  onStats?: (stats: LiveStats) => void;
  /** Fires when the user finishes the passage. */
  onFinish?: (stats: LiveStats) => void;
  /** Fires for each accepted typing key. Used by realtime duel sync. */
  onKey?: (key: string) => void;
  /** Reset everything — pass a fresh nonce (e.g. Date.now()) to remount. */
  resetKey?: number | string;
  /** Prevent typing while preserving the rendered passage. */
  disabled?: boolean;
  /** Tab restarts normal tests; duel disables that so Tab can stay browser-native. */
  allowRestart?: boolean;
  /** Opponent cursor, in passage character coordinates. */
  opponentCursorIndex?: number | null;
  /** Show opponent-coloured characters between your caret and theirs. */
  showOpponentTrail?: boolean;
  /** Ghost cursor (your replayed best run), in passage char coordinates. */
  ghostCursorIndex?: number | null;
  /** Show ghost-coloured chars between your caret and the ghost's. */
  showGhostTrail?: boolean;
}

const SPACE_DISPLAY = ' '; // non-breaking space so the empty cell renders
const FULL_MODE_BOTTOM_GAP = 88;
const CARET_DEFAULT_HEIGHT = 26;

interface CaretBox {
  left: number;
  top: number;
  height: number;
}

const ZERO_CARET: CaretBox = { left: 0, top: 0, height: CARET_DEFAULT_HEIGHT };

/**
 * The actual typing surface. Listens to global keydown so the user can just
 * start typing — no input element to focus. State is owned by a `TypingEngine`
 * instance; this component handles DOM wiring and caret/scroll measurement.
 */
export function TypingSurface({
  passage,
  onStats,
  onFinish,
  onKey,
  resetKey,
  disabled = false,
  allowRestart = true,
  opponentCursorIndex = null,
  showOpponentTrail = false,
  ghostCursorIndex = null,
  showGhostTrail = false,
}: Props) {
  const chars = useMemo(() => passage.split(''), [passage]);
  const lines = useMemo<Line[]>(() => buildLines(chars), [chars]);

  // One engine instance per surface mount. We swap its passage on `passage`/
  // `resetKey` change rather than re-allocating, but a fresh component always
  // gets a fresh engine.
  const engineRef = useRef<TypingEngine | null>(null);
  if (engineRef.current === null) engineRef.current = new TypingEngine(passage);
  const engine = engineRef.current;

  const [charStates, setCharStates] = useState<readonly CharState[]>(() => engine.getCharStates());
  const [cursor, setCursor] = useState(0);

  const onStatsRef = useRef(onStats);
  const onFinishRef = useRef(onFinish);
  const onKeyRef = useRef(onKey);
  const disabledRef = useRef(disabled);
  const allowRestartRef = useRef(allowRestart);

  useLayoutEffect(() => {
    onStatsRef.current = onStats;
    onFinishRef.current = onFinish;
    onKeyRef.current = onKey;
    disabledRef.current = disabled;
    allowRestartRef.current = allowRestart;
  });

  // Snapshot React state from the engine after a mutation. Engine is the
  // source of truth; React state is just the latest snapshot we render with.
  const syncFromEngine = useCallback(() => {
    setCharStates(engine.getCharStates());
    setCursor(engine.getCursor());
  }, [engine]);

  const emit = useCallback(() => {
    onStatsRef.current?.(engine.getLiveStats());
  }, [engine]);

  // ---- reset when passage changes or resetKey changes --------------------
  useEffect(() => {
    engine.load(passage);
    syncFromEngine();
    setScrollY(0);
    scrollYRef.current = 0;
    emit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passage, resetKey]);

  // ---- 200ms wall-clock ticker — moves time forward, freezes wpm/acc -----
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!engine.isDone()) emit();
    }, 200);
    return () => clearInterval(id);
  }, [engine, emit]);

  // ---- keystroke handler -------------------------------------------------
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (document.documentElement.dataset.tutorialOpen === 'true') return;

      // Disabled blocks typing but Tab→reset should still feel responsive.
      if (disabledRef.current && e.key !== 'Tab') return;

      const outcome = engine.handleKey(e, allowRestartRef.current);
      if (!outcome.changed) return;

      // The engine consumed it.
      e.preventDefault();
      syncFromEngine();

      const stats = engine.getLiveStats();
      onStatsRef.current?.(stats);
      if (outcome.forwardKey !== null) onKeyRef.current?.(outcome.forwardKey);
      if (outcome.finished) onFinishRef.current?.(stats);
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [engine, syncFromEngine]);

  // ---- caret position + auto-scroll --------------------------------------
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const scrollYRef = useRef(0);

  const [caret, setCaret] = useState<CaretBox>(ZERO_CARET);
  const [opponentCaret, setOpponentCaret] = useState<CaretBox>(ZERO_CARET);
  const [ghostCaret, setGhostCaret] = useState<CaretBox>(ZERO_CARET);
  const [scrollY, setScrollY] = useState(0);
  const [, setResizeNonce] = useState(0);

  const measureCaret = useCallback(() => {
    const wrap = wrapRef.current;
    const scroller = scrollerRef.current;
    if (!wrap || chars.length === 0) return;

    const positionFor = (cursorIndex: number): CaretBox | null => {
      const atEnd = cursorIndex >= chars.length;
      const idx = atEnd ? chars.length - 1 : Math.max(0, cursorIndex);
      const el = charRefs.current[idx];
      if (!el) return null;
      const wb = wrap.getBoundingClientRect();
      const tb = el.getBoundingClientRect();
      const scrollerY = scroller ? getTranslateY(scroller) : 0;
      const visibleTop = tb.top - wb.top;
      const contentTop = visibleTop - scrollerY;
      return {
        left: (atEnd ? tb.right : tb.left) - wb.left,
        top: contentTop,
        height: tb.height,
      };
    };

    const next = positionFor(cursor);
    if (!next) return;
    setCaret(next);

    if (opponentCursorIndex !== null) {
      const oc = positionFor(clamp(opponentCursorIndex, 0, chars.length));
      if (oc) setOpponentCaret(oc);
    }
    if (ghostCursorIndex !== null) {
      const gc = positionFor(clamp(ghostCursorIndex, 0, chars.length));
      if (gc) setGhostCaret(gc);
    }

    // ---- auto-scroll. Caret stays in its natural line until typing crosses
    // past the LAST visible line, then we pull the scroller up to keep the
    // caret pinned to that last line.
    const wb = wrap.getBoundingClientRect();
    const wrapStyle = getComputedStyle(wrap);
    const fontSizePx = parseFloat(wrapStyle.fontSize) || CARET_DEFAULT_HEIGHT;
    const lhRaw = wrapStyle.lineHeight;
    const lineH =
      lhRaw === 'normal'   ? fontSizePx * 1.2 :
      lhRaw.endsWith('px') ? parseFloat(lhRaw) :
                             parseFloat(lhRaw) * fontSizePx;

    const isFullMode = document.documentElement.dataset.passageLines === 'full';
    const fullModeHeight = Math.max(
      lineH,
      Math.floor(window.innerHeight - wb.top - FULL_MODE_BOTTOM_GAP),
    );

    if (isFullMode) {
      const h = `${fullModeHeight}px`;
      if (wrap.style.getPropertyValue('--tr-passage-full-height') !== h) {
        wrap.style.setProperty('--tr-passage-full-height', h);
      }
    } else if (wrap.style.getPropertyValue('--tr-passage-full-height')) {
      wrap.style.removeProperty('--tr-passage-full-height');
    }

    const rootMax = parseInt(
      getComputedStyle(document.documentElement)
        .getPropertyValue('--tr-passage-max-lines')
        .trim() || '3',
      10,
    );
    const fixedMaxLines = Number.isFinite(rootMax) && rootMax > 0 ? rootMax : 3;
    const maxLines = isFullMode
      ? Math.max(1, Math.floor(fullModeHeight / lineH))
      : fixedMaxLines;

    const currentLine = Math.max(0, Math.floor(next.top / lineH));
    const overflow = Math.max(0, currentLine - (maxLines - 1));
    const desiredScroll = -overflow * lineH;
    if (Math.abs(desiredScroll - scrollYRef.current) > 0.5) {
      scrollYRef.current = desiredScroll;
      setScrollY(desiredScroll);
    }
  }, [cursor, chars.length, opponentCursorIndex, ghostCursorIndex]);

  useLayoutEffect(() => {
    measureCaret();
  }, [measureCaret]);

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      setResizeNonce((n) => n + 1);
      measureCaret();
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [measureCaret]);

  const isTyping = engine.hasStarted() && !engine.isDone();

  return (
    <div
      className={styles.wrap}
      ref={wrapRef}
      data-disabled={disabled ? 'true' : undefined}
      data-tour="typing-surface"
    >
      <div
        ref={scrollerRef}
        className={styles.passageScroller}
        style={{ transform: `translateY(${scrollY}px)` }}
      >
        <div className={styles.passage}>
          {lines.map((line, li) => (
            <PassageLine
              key={li}
              line={line}
              state={charStates}
              cursor={cursor}
              charRefs={charRefs}
              opponentCursorIndex={showOpponentTrail ? opponentCursorIndex : null}
              ghostCursorIndex={showGhostTrail ? ghostCursorIndex : null}
            />
          ))}
        </div>
      </div>

      {/* Caret sits OUTSIDE the translated scroller. `caret.top` is in
          content space, so we add scrollY to get its visible y. */}
      <Caret className={`${styles.caret} ${isTyping ? styles.caretTyping : ''}`} box={caret} scrollY={scrollY} />
      {opponentCursorIndex !== null && (
        <Caret className={styles.opponentCaret} box={opponentCaret} scrollY={scrollY} />
      )}
      {ghostCursorIndex !== null && (
        <Caret className={styles.ghostCaret} box={ghostCaret} scrollY={scrollY} />
      )}
    </div>
  );
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function Caret({ className, box, scrollY }: { className: string; box: CaretBox; scrollY: number }) {
  return (
    <div
      className={className}
      style={{
        transform: `translate(${box.left}px, ${box.top + scrollY}px)`,
        height: box.height,
      }}
      aria-hidden
    />
  );
}

interface PassageLineProps {
  line: Line;
  state: readonly CharState[];
  cursor: number;
  charRefs: React.MutableRefObject<(HTMLSpanElement | null)[]>;
  opponentCursorIndex: number | null;
  ghostCursorIndex: number | null;
}

const PassageLine = memo(function PassageLine({
  line,
  state,
  cursor,
  charRefs,
  opponentCursorIndex,
  ghostCursorIndex,
}: PassageLineProps) {
  const trailAttrs = (idx: number) => ({
    'data-opponent':
      opponentCursorIndex !== null && idx >= cursor && idx < opponentCursorIndex
        ? 'true'
        : undefined,
    'data-ghost':
      ghostCursorIndex !== null && idx >= cursor && idx < ghostCursorIndex
        ? 'true'
        : undefined,
  });

  return (
    <div className={styles.line}>
      {line.tokens.map((tok, ti) => {
        if (tok.type === 'word') {
          return (
            <span key={ti} className={styles.word}>
              {tok.chars.map((c, ci) => {
                const i = tok.start + ci;
                return (
                  <span
                    key={i}
                    ref={(el) => { charRefs.current[i] = el; }}
                    data-state={state[i]}
                    {...trailAttrs(i)}
                    className={styles.char}
                  >
                    {c}
                  </span>
                );
              })}
            </span>
          );
        }
        return (
          <span
            key={ti}
            ref={(el) => { charRefs.current[tok.idx] = el; }}
            data-state={state[tok.idx]}
            {...trailAttrs(tok.idx)}
            className={`${styles.char} ${styles.spaceChar}`}
          >
            {SPACE_DISPLAY}
          </span>
        );
      })}
      {line.lineBreakIdx !== null && (
        <span
          ref={(el) => { charRefs.current[line.lineBreakIdx!] = el; }}
          data-state={state[line.lineBreakIdx]}
          {...trailAttrs(line.lineBreakIdx)}
          className={`${styles.char} ${styles.newline}`}
        >
          ↵
        </span>
      )}
    </div>
  );
});
