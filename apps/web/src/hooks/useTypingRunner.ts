import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LiveStats } from '../components/typing-surface';
import { readStoredWordDifficulty, type PassageDifficulty } from '../lib/wordDifficulty';
import type { QuoteLength, CodeLang } from '../lib/words';
import {
  DEFAULT_MODE_PARAMS,
  ZERO_STATS,
  apiModeParams,
  passageFor,
  recalculateStatsAtElapsed,
  type ModeParams,
  type SoloMode,
} from '../lib/typingMode';

interface UseTypingRunnerOptions {
  initialMode?: SoloMode;
}

/**
 * `useTypingRunner` is the state machine behind every "solo" typing page
 * (Ghost, Race, and the typing portion of Test). It owns:
 *
 *  - the active mode and its parameters (duration, wordCount, etc.)
 *  - the passage derived from those
 *  - the live stats coming back from `TypingSurface`
 *  - the "is the test finished" gate (auto-finish in time mode, otherwise
 *    finish when the surface fires `onFinish`)
 *  - the API mode-params payload for submitting results
 *
 * Pages compose this with their own UI and submit logic. The hook does not
 * call the API itself so it can stay generic across Ghost (submit + ghost
 * fetch), Race (submit but don't update friend), and Test (consistency math
 * + mode-specific zen/custom branches).
 */
export function useTypingRunner({ initialMode = 'words' }: UseTypingRunnerOptions = {}) {
  const [mode, setMode] = useState<SoloMode>(initialMode);
  const [params, setParams] = useState<ModeParams>(() => ({
    ...DEFAULT_MODE_PARAMS,
    difficulty: readStoredWordDifficulty(),
  }));

  const [resetKey, setResetKey] = useState(0);
  const [stats, setStats] = useState<LiveStats>(ZERO_STATS);
  const [finished, setFinished] = useState(false);
  const [finalStats, setFinalStats] = useState<LiveStats | null>(null);

  // Each param setter is a tiny helper so callers don't need to spread.
  const updateParam = useCallback(
    <K extends keyof ModeParams>(key: K, value: ModeParams[K]) => {
      setParams((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  // resetKey participates in passage memoisation so "type again" gives a fresh draw
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const passage = useMemo(() => passageFor(mode, params), [mode, params, resetKey]);

  const modeParams = useMemo(() => apiModeParams(mode, params), [mode, params]);

  const restart = useCallback(() => {
    setResetKey((k) => k + 1);
    setStats(ZERO_STATS);
    setFinished(false);
    setFinalStats(null);
  }, []);

  // Switching modes or any param is a fresh test.
  useEffect(() => {
    restart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, params]);

  const finishedRef = useRef(false);
  useEffect(() => { finishedRef.current = finished; }, [finished]);

  // Auto-finish for time-bounded mode; the page can wrap this for custom
  // finish logic (zen / code-time).
  const handleStats = useCallback(
    (s: LiveStats) => {
      setStats(s);
      if (finishedRef.current) return;
      if (mode === 'time' && s.elapsedSec >= params.duration) {
        setFinalStats(recalculateStatsAtElapsed(s, params.duration));
        setFinished(true);
      }
    },
    [mode, params.duration],
  );

  const handleFinish = useCallback(
    (s: LiveStats) => {
      // Time mode is owned by the clock, not the passage end.
      if (mode === 'time') return;
      setFinalStats(s);
      setFinished(true);
    },
    [mode],
  );

  // Convenience: build the standard submission payload for the current state.
  const buildSubmission = useCallback(
    (final: LiveStats): {
      mode: SoloMode;
      modeParams: Record<string, unknown>;
      wpm: number;
      rawWpm: number;
      accuracy: number;
      consistency: number;
      charsCorrect: number;
      charsIncorrect: number;
      errors: number;
      duration: number;
      chartData: LiveStats['ticks'];
    } => ({
      mode,
      modeParams,
      wpm: final.wpm,
      rawWpm: final.rawWpm,
      accuracy: final.accuracy,
      consistency: 0,
      charsCorrect: final.charsCorrect,
      charsIncorrect: Math.max(0, final.rawCharsTyped - final.charsCorrect),
      errors: final.errors,
      duration: final.elapsedSec,
      chartData: final.ticks,
    }),
    [mode, modeParams],
  );

  const isTimeBound = mode === 'time';
  const timeRemaining = isTimeBound
    ? Math.max(0, params.duration - stats.elapsedSec)
    : 0;
  const displayStats = finished ? finalStats ?? stats : stats;

  return {
    mode,
    setMode,
    params,
    updateParam,
    setDifficulty: useCallback(
      (d: PassageDifficulty) => updateParam('difficulty', d),
      [updateParam],
    ),
    setDuration:    useCallback((d: number) => updateParam('duration', d), [updateParam]),
    setWordCount:   useCallback((n: number) => updateParam('wordCount', n), [updateParam]),
    setNumberCount: useCallback((n: number) => updateParam('numberCount', n), [updateParam]),
    setQuoteLength: useCallback((q: QuoteLength) => updateParam('quoteLength', q), [updateParam]),
    setCodeLang:    useCallback((l: CodeLang) => updateParam('codeLang', l), [updateParam]),
    setCodeLines:   useCallback((n: number) => updateParam('codeLines', n), [updateParam]),

    resetKey,
    passage,
    modeParams,
    stats,
    finished,
    finalStats,
    displayStats,
    isTimeBound,
    timeRemaining,
    handleStats,
    handleFinish,
    restart,
    setFinalStats,
    setFinished,

    buildSubmission,
  };
}

export type TypingRunner = ReturnType<typeof useTypingRunner>;
