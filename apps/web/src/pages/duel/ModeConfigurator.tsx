import { Pill } from '../../components/pill';
import {
  CODE_LANGS,
  CODE_LINE_COUNTS,
  DUEL_MODES,
  NUMBER_COUNTS,
  QUOTE_LENGTHS,
  WORD_COUNTS,
  WORD_DIFFICULTIES,
  defaultParams,
  normaliseParams,
} from './options';
import type { DuelMode } from './types';
import styles from './Duel.module.css';

interface Props {
  mode: DuelMode;
  modeParams: Record<string, unknown>;
  editable: boolean;
  onChange: (mode: DuelMode, modeParams: Record<string, unknown>) => void;
}

export function ModeConfigurator({
  mode,
  modeParams,
  editable,
  onChange,
}: Props) {
  const params = normaliseParams(mode, modeParams);

  const setMode = (nextMode: DuelMode) => {
    if (!editable) return;
    onChange(nextMode, defaultParams(nextMode));
  };

  const setParams = (nextParams: Record<string, unknown>) => {
    if (!editable) return;
    onChange(mode, nextParams);
  };

  return (
    <div className={styles.modeConfigurator} data-editable={editable ? 'true' : 'false'}>
      <div className={styles.modeRow}>
        {DUEL_MODES.map((item) => (
          <Pill
            key={item}
            active={item === mode}
            disabled={!editable}
            onClick={() => setMode(item)}
          >
            {item}
          </Pill>
        ))}
      </div>

      <div className={styles.subRow}>
        {mode === 'words' && (
          <>
            {WORD_COUNTS.map((count) => (
              <Pill
                key={count}
                active={params.count === count}
                disabled={!editable}
                onClick={() => setParams({ ...params, count })}
              >
                {count}
              </Pill>
            ))}
            <span className={styles.modeDivider} />
            {WORD_DIFFICULTIES.map((difficulty) => (
              <Pill
                key={difficulty}
                active={params.difficulty === difficulty}
                disabled={!editable}
                onClick={() => setParams({ ...params, difficulty })}
              >
                {difficulty === 'expert' ? 'xprt' : difficulty}
              </Pill>
            ))}
          </>
        )}

        {mode === 'quote' && QUOTE_LENGTHS.map((length) => (
          <Pill
            key={length}
            active={params.length === length}
            disabled={!editable}
            onClick={() => setParams({ length })}
          >
            {length}
          </Pill>
        ))}

        {mode === 'numbers' && NUMBER_COUNTS.map((count) => (
          <Pill
            key={count}
            active={params.count === count}
            disabled={!editable}
            onClick={() => setParams({ count })}
          >
            {count}
          </Pill>
        ))}

        {mode === 'code' && (
          <>
            {CODE_LANGS.map((lang) => (
              <Pill
                key={lang}
                active={params.lang === lang}
                disabled={!editable}
                onClick={() => setParams({ ...params, lang })}
              >
                {lang}
              </Pill>
            ))}
            <span className={styles.modeDivider} />
            {CODE_LINE_COUNTS.map((lines) => (
              <Pill
                key={lines}
                active={params.lines === lines}
                disabled={!editable}
                onClick={() => setParams({ ...params, lines })}
              >
                {lines}
              </Pill>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
