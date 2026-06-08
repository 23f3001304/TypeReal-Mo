/**
 * Test-page-specific state machine.
 *
 * Mirrors `useTypingRunner` for the Ghost/Race pages but adds the modes that
 * those pages don't support: `zen` (no end), `custom` (paste-your-own),
 * `code` with `kind = 'time' | 'lines'`, plus the custom-editor lifecycle
 * (`customStarted` toggles between editor and surface).
 *
 * Owns: mode + per-mode params + passage + reset key + stats + finished +
 * the submit-on-finish effect.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LiveStats } from '../../components/typing-surface';
import { api, type TestMode } from '../../lib/api';
import { useUser } from '../../hooks/useUser';
import {
  CODE_DURATIONS,
  CODE_LINE_COUNTS,
  NUMBER_COUNTS,
  TIME_DURATIONS,
  TIME_MODE_WORDS,
  WORD_COUNTS,
  ZERO_STATS,
  computeConsistency,
  recalculateStatsAtElapsed,
} from '../../lib/typingMode';
import {
  WORD_DIFFICULTY_STORAGE_KEY,
  isPassageDifficulty,
  readStoredWordDifficulty,
  type PassageDifficulty,
} from '../../lib/wordDifficulty';
import {
  pickCodeLines,
  pickNumbers,
  pickPassage,
  pickQuote,
  type CodeLang,
  type QuoteLength,
} from '../../lib/words';
import type { CodeKind, Mode } from './options';

export interface TestRunner {
  // mode + params
  mode: Mode;
  setMode: (m: Mode) => void;
  duration: (typeof TIME_DURATIONS)[number];
  setDuration: (n: (typeof TIME_DURATIONS)[number]) => void;
  wordCount: (typeof WORD_COUNTS)[number];
  setWordCount: (n: (typeof WORD_COUNTS)[number]) => void;
  wordDifficulty: PassageDifficulty;
  setWordDifficulty: (d: PassageDifficulty) => void;
  numberCount: (typeof NUMBER_COUNTS)[number];
  setNumberCount: (n: (typeof NUMBER_COUNTS)[number]) => void;
  quoteLength: QuoteLength;
  setQuoteLength: (q: QuoteLength) => void;
  codeLang: CodeLang;
  setCodeLang: (l: CodeLang) => void;
  codeKind: CodeKind;
  setCodeKind: (k: CodeKind) => void;
  codeLineCount: (typeof CODE_LINE_COUNTS)[number];
  setCodeLineCount: (n: (typeof CODE_LINE_COUNTS)[number]) => void;
  codeDuration: (typeof CODE_DURATIONS)[number];
  setCodeDuration: (n: (typeof CODE_DURATIONS)[number]) => void;
  customText: string;
  setCustomText: (s: string) => void;
  customStarted: boolean;
  setCustomStarted: (b: boolean) => void;

  // runtime
  passage: string;
  resetKey: number;
  stats: LiveStats;
  finished: boolean;
  finalStats: LiveStats | null;
  restart: () => void;
  handleStats: (s: LiveStats) => void;
  handleFinish: (s: LiveStats) => void;
  finishZen: () => void;

  // derived
  activeTimeLimit: number | null;
  isTimeBound: boolean;
  timeRemaining: number;
  showCustomEditor: boolean;
}

export function useTestRunner(): TestRunner {
  const { user } = useUser();

  const [mode, setMode] = useState<Mode>('words');
  const [duration, setDuration] = useState<(typeof TIME_DURATIONS)[number]>(60);
  const [wordCount, setWordCount] = useState<(typeof WORD_COUNTS)[number]>(25);
  const [wordDifficulty, setWordDifficulty] = useState<PassageDifficulty>(() => readStoredWordDifficulty());
  const [numberCount, setNumberCount] = useState<(typeof NUMBER_COUNTS)[number]>(25);
  const [quoteLength, setQuoteLength] = useState<QuoteLength>('medium');
  const [codeLang, setCodeLang] = useState<CodeLang>('javascript');
  const [codeKind, setCodeKind] = useState<CodeKind>('lines');
  const [codeLineCount, setCodeLineCount] = useState<(typeof CODE_LINE_COUNTS)[number]>(10);
  const [codeDuration, setCodeDuration] = useState<(typeof CODE_DURATIONS)[number]>(60);
  const [customText, setCustomText] = useState('');
  // Custom mode: editor stays visible until the user clicks "Start typing →"
  // so characters typed in the textarea don't register as test keystrokes.
  const [customStarted, setCustomStarted] = useState(false);

  const [resetKey, setResetKey] = useState(0);
  const [stats, setStats] = useState<LiveStats>(ZERO_STATS);
  const [finished, setFinished] = useState(false);
  const [finalStats, setFinalStats] = useState<LiveStats | null>(null);

  const passage = useMemo(() => {
    switch (mode) {
      case 'words':   return pickPassage(wordCount, wordDifficulty);
      case 'time':    return pickPassage(TIME_MODE_WORDS, wordDifficulty);
      case 'quote':   return pickQuote(quoteLength);
      // Zen has no fixed passage — a long enough buffer so the user can type
      // freely until Tab restarts or the "finish" pill stops them.
      case 'zen':     return pickPassage(200, wordDifficulty);
      case 'numbers': return pickNumbers(numberCount);
      // code-time gives 30 lines so the typist never runs out within the
      // longest duration.
      case 'code':    return codeKind === 'lines'
        ? pickCodeLines(codeLang, codeLineCount)
        : pickCodeLines(codeLang, 30);
      case 'custom':  return customText.trim();
      default:        return '';
    }
    // resetKey participates so "type again" gives a fresh draw
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, wordCount, wordDifficulty, duration, quoteLength, numberCount, codeLang, codeKind, codeLineCount, customText, resetKey]);

  const restart = useCallback(() => {
    setResetKey((k) => k + 1);
    setStats(ZERO_STATS);
    setFinished(false);
    setFinalStats(null);
  }, []);

  // Switching modes or any param is a fresh test. Custom mode also resets
  // the "started" flag so the editor reappears.
  useEffect(() => {
    restart();
    setCustomStarted(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, duration, wordCount, wordDifficulty, quoteLength, numberCount, codeLang, codeKind, codeLineCount, codeDuration]);

  // The widget broadcasts difficulty changes; the storage listener catches
  // it from other tabs. Both keep `wordDifficulty` in sync without remount.
  useEffect(() => {
    const onDifficulty = (event: Event) => {
      const detail = (event as CustomEvent<{ difficulty?: unknown }>).detail;
      if (isPassageDifficulty(detail?.difficulty)) setWordDifficulty(detail.difficulty);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === WORD_DIFFICULTY_STORAGE_KEY && isPassageDifficulty(event.newValue)) {
        setWordDifficulty(event.newValue);
      }
    };
    window.addEventListener('tr:word-difficulty-change', onDifficulty);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('tr:word-difficulty-change', onDifficulty);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const finishedRef = useRef(false);
  useEffect(() => { finishedRef.current = finished; }, [finished]);

  const activeTimeLimit =
    mode === 'time' ? duration :
    mode === 'code' && codeKind === 'time' ? codeDuration :
    null;
  const isTimeBound = activeTimeLimit !== null;
  const timeRemaining = isTimeBound
    ? Math.max(0, activeTimeLimit! - stats.elapsedSec)
    : 0;

  const handleStats = useCallback(
    (s: LiveStats) => {
      setStats(s);
      if (finishedRef.current) return;
      const limit =
        mode === 'time' ? duration :
        mode === 'code' && codeKind === 'time' ? codeDuration :
        null;
      if (limit !== null && s.elapsedSec >= limit) {
        setFinalStats(recalculateStatsAtElapsed(s, limit));
        setFinished(true);
      }
    },
    [mode, duration, codeKind, codeDuration],
  );

  const handleFinish = useCallback(
    (s: LiveStats) => {
      // Time-driven modes are finished by the clock, not by passage end.
      if (mode === 'zen' || mode === 'time' || (mode === 'code' && codeKind === 'time')) return;
      setFinalStats(s);
      setFinished(true);
    },
    [mode, codeKind],
  );

  // Zen finishes either via Tab→restart or the explicit "finish" pill.
  const finishZen = useCallback(() => {
    if (mode !== 'zen' || finished) return;
    setFinalStats(stats);
    setFinished(true);
  }, [mode, finished, stats]);

  // Submit completed tests for logged-in users. Anonymous runs aren't sent
  // (they'd just be rows the user can't view).
  const submittedRef = useRef<LiveStats | null>(null);
  useEffect(() => {
    if (!finished || !finalStats) return;
    if (submittedRef.current === finalStats) return;
    if (!user) return;
    submittedRef.current = finalStats;

    const modeParams: Record<string, unknown> =
      mode === 'time'    ? { duration, difficulty: wordDifficulty } :
      mode === 'words'   ? { count: wordCount, difficulty: wordDifficulty } :
      mode === 'quote'   ? { length: quoteLength } :
      mode === 'numbers' ? { count: numberCount } :
      mode === 'code'    ? { lang: codeLang, kind: codeKind, ...(codeKind === 'lines' ? { lines: codeLineCount } : { duration: codeDuration }) } :
      mode === 'zen'     ? { difficulty: wordDifficulty } :
      mode === 'custom'  ? { length: passage.length } :
      {};

    api.submitTest({
      mode: mode as TestMode,
      modeParams,
      wpm:            finalStats.wpm,
      rawWpm:         finalStats.rawWpm,
      accuracy:       finalStats.accuracy,
      consistency:    computeConsistency(finalStats.ticks),
      charsCorrect:   finalStats.charsCorrect,
      charsIncorrect: Math.max(0, finalStats.rawCharsTyped - finalStats.charsCorrect),
      errors:         finalStats.errors,
      duration:       finalStats.elapsedSec,
      chartData:      finalStats.ticks,
    }).catch(() => { /* fail-quiet */ });
  }, [finished, finalStats, user, mode, duration, wordCount, wordDifficulty, quoteLength, numberCount, codeLang, codeKind, codeLineCount, codeDuration, passage.length]);

  const showCustomEditor = mode === 'custom' && !customStarted;

  return {
    mode, setMode,
    duration, setDuration,
    wordCount, setWordCount,
    wordDifficulty, setWordDifficulty,
    numberCount, setNumberCount,
    quoteLength, setQuoteLength,
    codeLang, setCodeLang,
    codeKind, setCodeKind,
    codeLineCount, setCodeLineCount,
    codeDuration, setCodeDuration,
    customText, setCustomText,
    customStarted, setCustomStarted,

    passage, resetKey, stats, finished, finalStats,
    restart, handleStats, handleFinish, finishZen,

    activeTimeLimit, isTimeBound, timeRemaining, showCustomEditor,
  };
}
