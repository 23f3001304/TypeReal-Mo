import { Link } from 'react-router-dom';
import { Button } from '../../components/button';
import { Panel } from '../../components/panel';
import type { LiveStats } from '../../components/typing-surface';
import type { GhostRun } from '../../lib/api';
import { formatElapsed } from '../../lib/typingMode';
import { Stat } from './Stat';
import styles from './Ghost.module.css';

interface Props {
  stats: LiveStats;
  ghost: GhostRun | null;
  savedNote: 'better' | 'noChange' | null;
  onRestart: () => void;
}

export function GhostResultCard({
  stats,
  ghost,
  savedNote,
  onRestart,
}: Props) {
  const beatGhost = Boolean(ghost && stats.wpm >= ghost.wpm);
  const headline = !ghost
    ? 'Baseline set.'
    : beatGhost ? 'You beat your ghost.' : 'Ghost wins this round.';

  return (
    <Panel className={styles.resultPanel}>
      <div className={styles.resultHead}>
        <div className={styles.resultTitle}>{headline}</div>
        {savedNote && (
          <div className={styles.resultSub}>
            {savedNote === 'better'
              ? 'New ghost saved. Next run will race this pace.'
              : 'Saved to history. Ghost stays as your best.'}
          </div>
        )}
      </div>

      <div className={styles.resultStats}>
        <Stat label="wpm" value={Math.round(stats.wpm)} />
        <Stat label="acc" value={`${stats.accuracy.toFixed(1)}%`} />
        <Stat label="time" value={formatElapsed(stats.elapsedSec)} />
        {ghost && (
          <>
            <Stat label="ghost wpm" value={Math.round(ghost.wpm)} tone="ghost" />
            <Stat
              label="vs ghost"
              value={`${stats.wpm >= ghost.wpm ? '+' : ''}${Math.round(stats.wpm - ghost.wpm)} wpm`}
              tone={stats.wpm >= ghost.wpm ? 'ahead' : 'behind'}
            />
          </>
        )}
      </div>

      <div className={styles.resultActions}>
        <Button variant="primary" onClick={onRestart}>Race again →</Button>
        <Link to="/history" className={styles.resultSecondary}>View in history →</Link>
      </div>
    </Panel>
  );
}
