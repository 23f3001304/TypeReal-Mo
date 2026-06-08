import type { MatchProgress } from '../../lib/api';
import { stateLabel } from './helpers';
import styles from './Duel.module.css';

interface Props {
  label: string;
  name: string;
  state: MatchProgress['state'];
  progress: number;
  opponent?: boolean;
}

export function PlayerRow({
  label,
  name,
  state,
  progress,
  opponent = false,
}: Props) {
  return (
    <div className={`${styles.playerRow} ${opponent ? styles.playerRowOpponent : ''}`}>
      <div>
        <div className={styles.tileLabel}>{label}</div>
        <div className={styles.tileName}>{name}</div>
      </div>
      <div className={styles.playerMeta}>
        <span>{stateLabel(state)}</span>
        <span className="tr-tnum">{progress}%</span>
      </div>
    </div>
  );
}
