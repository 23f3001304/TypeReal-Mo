import { Link } from 'react-router-dom';
import { Button } from '../../components/button';
import { Panel } from '../../components/panel';
import { ResultChart } from '../../components/result-chart';
import type { LiveStats } from '../../components/typing-surface';
import { formatElapsed } from '../../lib/typingMode';
import { Stat } from './Stat';
import styles from './Test.module.css';

const PASS_THRESHOLD = 70;

interface Props {
  stats: LiveStats;
  onRestart: () => void;
  isLoggedIn: boolean;
}

export function ResultCard({ stats, onRestart, isLoggedIn }: Props) {
  const failed = stats.accuracy < PASS_THRESHOLD;
  return (
    <Panel className={`${styles.resultPanel} ${failed ? styles.resultPanelFailed : ''}`}>
      {failed && (
        <div className={styles.failedBadge}>
          <span className={styles.failedDot} aria-hidden /> test failed
        </div>
      )}

      <div className={styles.resultWpmBlock}>
        <div
          className={`${styles.resultWpmNumber} ${failed ? styles.resultWpmNumberFailed : ''}`}
        >
          <span className="tr-tnum">{stats.wpm}</span>
        </div>
        <div className={styles.resultWpmUnit}>wpm</div>
      </div>

      {failed && (
        <p className={styles.failedMsg}>
          Accuracy fell below {PASS_THRESHOLD}%. Slow down a beat and run it again.
        </p>
      )}

      <div className={styles.resultStats}>
        <Stat label="raw" value={stats.rawWpm} />
        <Stat
          label="accuracy"
          value={`${stats.accuracy.toFixed(1)}%`}
          tone={failed ? 'error' : undefined}
        />
        <Stat label="errors" value={stats.errors} />
        <Stat label="time" value={formatElapsed(stats.elapsedSec)} />
      </div>

      <ResultChart ticks={stats.ticks} />

      <div className={styles.resultActions}>
        <Button variant="primary" onClick={onRestart}>
          Type again →
        </Button>
        {!failed && (isLoggedIn ? (
          <Link to="/history" className={styles.resultSecondary}>
            View in history →
          </Link>
        ) : (
          <Link to="/signup" className={styles.resultSecondary}>
            Sign up to save this →
          </Link>
        ))}
      </div>
    </Panel>
  );
}
