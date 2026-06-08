import { useMemo } from 'react';
import styles from './styles.module.css';

/**
 * Meteors - animated falling-meteor backdrop.
 *
 * Adapted from the Magic UI / Aceternity "Meteors" component
 * (https://magicui.design/docs/components/meteors,
 *  https://ui.aceternity.com/components/meteors).
 *
 * Each meteor is a single <span> with a CSS pseudo-element trail.
 * Trajectory is a 215° rotated translateX so it falls diagonally.
 * Counts, delays, and durations are randomised per mount.
 */
interface Props {
  /** Number of meteors. Default 18 - restrained for the engineered-minimal feel. */
  number?: number;
}

export function Meteors({ number = 18 }: Props) {
  const meteors = useMemo(
    () =>
      Array.from({ length: number }, () => ({
        // Spread starting positions across (and slightly past) the right edge
        // so they enter the visible area diagonally as the animation runs.
        left: Math.random() * 130 - 15,
        // Top jitter so they don't all start exactly at the same y.
        top: Math.random() * -40,
        delay: Math.random() * 6,
        duration: Math.random() * 6 + 5,
      })),
    [number],
  );

  return (
    <div className={styles.wrap} aria-hidden>
      {meteors.map((m, i) => (
        <span
          key={i}
          className={styles.meteor}
          style={{
            left: `${m.left}%`,
            top: `${m.top}px`,
            animationDelay: `${m.delay}s`,
            animationDuration: `${m.duration}s`,
          }}
        />
      ))}
    </div>
  );
}
