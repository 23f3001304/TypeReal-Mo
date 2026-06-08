/**
 * Top mode pill row + per-mode sub-options row for the Test page.
 *
 * Lifted out of Test.tsx because the JSX for the seven modes (time / words
 * / quote / numbers / code / zen / custom) was ~100 lines on its own.
 */

import { AnimatePresence, motion } from 'framer-motion';
import { Pill } from '../../components/pill';
import {
  CODE_DURATIONS,
  CODE_LANGS,
  CODE_LINE_COUNTS,
  NUMBER_COUNTS,
  QUOTE_LENGTHS,
  TIME_DURATIONS,
  WORD_COUNTS,
} from '../../lib/typingMode';
import type { CodeKind } from './options';
import { MODES } from './options';
import type { TestRunner } from './useTestRunner';
import styles from './Test.module.css';

interface Props {
  runner: TestRunner;
}

export function TestModeBar({ runner }: Props) {
  const r = runner;
  return (
    <>
      <div className={styles.modeRow} data-tour="test-modes">
        {MODES.map((m) => (
          <Pill key={m} active={m === r.mode} onClick={() => r.setMode(m)}>
            {m}
          </Pill>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={`subrow-${r.mode}-${r.codeKind}`}
          className={styles.subRow}
          data-tour="test-suboptions"
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
        >
          {r.mode === 'time' && (
            <div className={styles.subPills}>
              {TIME_DURATIONS.map((n) => (
                <Pill key={n} active={n === r.duration} onClick={() => r.setDuration(n)}>{n}</Pill>
              ))}
            </div>
          )}

          {r.mode === 'words' && (
            <div className={styles.subPills}>
              {WORD_COUNTS.map((n) => (
                <Pill key={n} active={n === r.wordCount} onClick={() => r.setWordCount(n)}>{n}</Pill>
              ))}
            </div>
          )}

          {r.mode === 'quote' && (
            <div className={styles.subPills}>
              {QUOTE_LENGTHS.map((l) => (
                <Pill key={l} active={l === r.quoteLength} onClick={() => r.setQuoteLength(l)}>{l}</Pill>
              ))}
            </div>
          )}

          {r.mode === 'numbers' && (
            <div className={styles.subPills}>
              {NUMBER_COUNTS.map((n) => (
                <Pill key={n} active={n === r.numberCount} onClick={() => r.setNumberCount(n)}>{n}</Pill>
              ))}
            </div>
          )}

          {r.mode === 'code' && (
            <div className={styles.subPills}>
              {CODE_LANGS.map((l) => (
                <Pill key={l} active={l === r.codeLang} onClick={() => r.setCodeLang(l)}>{l}</Pill>
              ))}
              <span className={styles.modeDivider} />
              {(['lines', 'time'] as CodeKind[]).map((k) => (
                <Pill key={k} active={k === r.codeKind} onClick={() => r.setCodeKind(k)}>{k}</Pill>
              ))}
              <span className={styles.modeDivider} />
              {r.codeKind === 'lines'
                ? CODE_LINE_COUNTS.map((n) => (
                    <Pill key={n} active={n === r.codeLineCount} onClick={() => r.setCodeLineCount(n)}>{n}</Pill>
                  ))
                : CODE_DURATIONS.map((n) => (
                    <Pill key={n} active={n === r.codeDuration} onClick={() => r.setCodeDuration(n)}>{n}s</Pill>
                  ))}
            </div>
          )}

          {r.mode === 'zen' && (
            <div className={styles.subPills}>
              <Pill onClick={r.finishZen}>finish ↵</Pill>
            </div>
          )}

          {r.mode === 'custom' && r.customStarted && r.passage.length > 0 && (
            <div className={styles.subPills}>
              <Pill onClick={() => r.setCustomStarted(false)}>edit text</Pill>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </>
  );
}
