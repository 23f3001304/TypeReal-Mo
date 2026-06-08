/**
 * ModeControls — the mode-selector pill row + the per-mode sub-options row,
 * shared by Ghost and Race (and any future page that wants the same Test-
 * minus-zen-and-custom shape).
 *
 * Test.tsx uses a richer variant with zen/custom and code time-mode, so it
 * builds its rows directly rather than going through this component.
 */

import { AnimatePresence, motion } from 'framer-motion';
import { Pill } from '../pill';
import {
  CODE_LANGS,
  CODE_LINE_COUNTS,
  NUMBER_COUNTS,
  QUOTE_LENGTHS,
  SOLO_MODES,
  TIME_DURATIONS,
  WORD_COUNTS,
} from '../../lib/typingMode';
import { WORD_DIFFICULTIES } from '../../lib/wordDifficulty';
import type { TypingRunner } from '../../hooks/useTypingRunner';

interface Props {
  runner: TypingRunner;
  /** CSS-module class names from the host page so the styling lives there. */
  classes: {
    modeRow: string;
    subRow: string;
    modeDivider: string;
  };
}

export function ModeControls({ runner, classes }: Props) {
  const { mode, setMode, params } = runner;

  return (
    <>
      <div className={classes.modeRow}>
        {SOLO_MODES.map((m) => (
          <Pill key={m} active={m === mode} onClick={() => setMode(m)}>
            {m}
          </Pill>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={`subrow-${mode}`}
          className={classes.subRow}
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
        >
          {mode === 'time' && (
            <>
              {TIME_DURATIONS.map((n) => (
                <Pill key={n} active={n === params.duration} onClick={() => runner.setDuration(n)}>
                  {n}
                </Pill>
              ))}
              <span className={classes.modeDivider} />
              {WORD_DIFFICULTIES.map((d) => (
                <Pill key={d} active={d === params.difficulty} onClick={() => runner.setDifficulty(d)}>
                  {d === 'expert' ? 'xprt' : d}
                </Pill>
              ))}
            </>
          )}

          {mode === 'words' && (
            <>
              {WORD_COUNTS.map((n) => (
                <Pill key={n} active={n === params.wordCount} onClick={() => runner.setWordCount(n)}>
                  {n}
                </Pill>
              ))}
              <span className={classes.modeDivider} />
              {WORD_DIFFICULTIES.map((d) => (
                <Pill key={d} active={d === params.difficulty} onClick={() => runner.setDifficulty(d)}>
                  {d === 'expert' ? 'xprt' : d}
                </Pill>
              ))}
            </>
          )}

          {mode === 'quote' &&
            QUOTE_LENGTHS.map((l) => (
              <Pill key={l} active={l === params.quoteLength} onClick={() => runner.setQuoteLength(l)}>
                {l}
              </Pill>
            ))}

          {mode === 'numbers' &&
            NUMBER_COUNTS.map((n) => (
              <Pill key={n} active={n === params.numberCount} onClick={() => runner.setNumberCount(n)}>
                {n}
              </Pill>
            ))}

          {mode === 'code' && (
            <>
              {CODE_LANGS.map((l) => (
                <Pill key={l} active={l === params.codeLang} onClick={() => runner.setCodeLang(l)}>
                  {l}
                </Pill>
              ))}
              <span className={classes.modeDivider} />
              {CODE_LINE_COUNTS.map((n) => (
                <Pill key={n} active={n === params.codeLines} onClick={() => runner.setCodeLines(n)}>
                  {n}
                </Pill>
              ))}
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </>
  );
}
