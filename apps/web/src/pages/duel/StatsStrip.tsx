import type { DuelResult, MatchProgress } from '../../lib/api';
import { formatElapsed, stateLabel } from './helpers';
import styles from './Duel.module.css';

interface Props {
  self: MatchProgress;
  opponent: MatchProgress;
  opponentState: MatchProgress['state'];
  elapsedSec: number;
  finished: boolean;
  result: DuelResult | null;
}

export function StatsStrip({
  self,
  opponent,
  opponentState,
  elapsedSec,
  finished,
  result,
}: Props) {
  const displayWpm = result?.wpm ?? self.wpm;
  const displayAccuracy = result?.accuracy ?? self.accuracy;
  const gap = opponent.cursorIndex - self.cursorIndex;
  const opponentLabel = stateLabel(opponentState);

  return (
    <section className={styles.statsStrip}>
      <Stat label="wpm" value={displayWpm} />
      <Stat label="acc" value={`${displayAccuracy.toFixed(1)}%`} />
      <Stat label={finished ? 'time' : 'time'} value={formatElapsed(result?.time ?? elapsedSec)} />
      <Stat label="opponent" value={opponentLabel} opponent />
      <Stat
        label="gap"
        value={gap === 0 ? 'level' : `${gap > 0 ? '+' : ''}${gap} chars`}
        opponent={gap > 0}
      />
    </section>
  );
}

function Stat({
  label,
  value,
  opponent = false,
}: {
  label: string;
  value: string | number;
  opponent?: boolean;
}) {
  return (
    <div className={`${styles.stat} ${opponent ? styles.statOpponent : ''}`}>
      <div className={styles.statValue}>{value}</div>
      <div className={styles.statLabel}>{label}</div>
    </div>
  );
}
