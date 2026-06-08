import { useMemo } from 'react';
import styles from './styles.module.css';

/**
 * CharacterRain - character version of the Meteors pattern.
 *
 * Each "drop" is a single random character (alphanumeric or symbol)
 * that translates diagonally from upper-right to lower-left while fading.
 * Like Matrix rain, but engineered-minimal: one accent character at the
 * head, sparse density, the rest in muted fg.
 */

const POOL =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,;!?@#$%&*';

function pickChar() {
  return POOL[Math.floor(Math.random() * POOL.length)];
}

interface Props {
  /** Number of falling characters. Default 22 - sparse enough to read as texture. */
  number?: number;
}

export function CharacterRain({ number = 22 }: Props) {
  const drops = useMemo(
    () =>
      Array.from({ length: number }, () => ({
        char: pickChar(),
        // Spread starting positions across (and past) the right edge so they
        // enter the visible area diagonally as the animation runs.
        left: Math.random() * 130 - 15,
        top: Math.random() * -40,
        delay: Math.random() * 6,
        duration: Math.random() * 6 + 5,
        // Roughly 1 in 8 characters is accent-coloured - gives the rain its
        // one bright leader per cluster.
        accent: Math.random() < 0.12,
      })),
    [number],
  );

  return (
    <div className={styles.wrap} aria-hidden>
      {drops.map((d, i) => (
        <span
          key={i}
          className={d.accent ? styles.dropAccent : styles.drop}
          style={{
            left: `${d.left}%`,
            top: `${d.top}px`,
            animationDelay: `${d.delay}s`,
            animationDuration: `${d.duration}s`,
          }}
        >
          {d.char}
        </span>
      ))}
    </div>
  );
}
