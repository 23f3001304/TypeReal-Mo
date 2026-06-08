import { useEffect, useMemo, useState } from 'react';
import styles from './styles.module.css';

/**
 * TypingField - a backdrop of mini typewriters.
 *
 * Each slot picks a word from the pool, types it character-by-character with
 * a blinking caret, holds when complete, erases, picks a new word, repeats.
 * Slots are scattered across the parent with randomized timing so they read
 * as a quiet field of typists rather than a single hero animation.
 */

const WORDS = [
  'hello world',
  'swift',
  'ready',
  'type real',
  'flow state',
  'fast',
  'words',
  'practice',
  'instrument',
  'rhythm',
  'cadence',
  'monospace',
  'caret',
  'duel',
  'precision',
  'steady',
];

const TYPE_MS = [70, 130];   // ms per character while typing (random within range)
const ERASE_MS = [35, 60];   // ms per character while erasing
const HOLD_MS = 1400;        // ms to hold once a word is fully typed

function rand(min: number, max: number) {
  return Math.random() * (max - min) + min;
}

function pickWord(prev?: string) {
  for (let i = 0; i < 8; i++) {
    const w = WORDS[Math.floor(Math.random() * WORDS.length)];
    if (w !== prev) return w;
  }
  return WORDS[0];
}

interface SlotProps {
  left: number;
  top: number;
  startDelay: number;
}

function Slot({ left, top, startDelay }: SlotProps) {
  const [word, setWord] = useState<string>(() => pickWord());
  const [typed, setTyped] = useState('');
  const [phase, setPhase] = useState<'idle' | 'typing' | 'hold' | 'erasing'>('idle');

  // Initial delay before this slot starts its first word
  useEffect(() => {
    const t = setTimeout(() => setPhase('typing'), startDelay);
    return () => clearTimeout(t);
  }, [startDelay]);

  // Phase machine
  useEffect(() => {
    let t: number | undefined;
    if (phase === 'typing') {
      if (typed.length < word.length) {
        t = window.setTimeout(
          () => setTyped(word.slice(0, typed.length + 1)),
          rand(TYPE_MS[0], TYPE_MS[1]),
        );
      } else {
        t = window.setTimeout(() => setPhase('hold'), HOLD_MS);
      }
    } else if (phase === 'hold') {
      // immediate, but separate for clarity
      t = window.setTimeout(() => setPhase('erasing'), 0);
    } else if (phase === 'erasing') {
      if (typed.length > 0) {
        t = window.setTimeout(
          () => setTyped(typed.slice(0, -1)),
          rand(ERASE_MS[0], ERASE_MS[1]),
        );
      } else {
        // Bundle the word pick + phase change into one timer so we don't
        // setState inside the effect body (that loops infinitely).
        t = window.setTimeout(() => {
          setWord(pickWord(word));
          setPhase('typing');
        }, 400);
      }
    }
    return () => {
      if (t) clearTimeout(t);
    };
  }, [phase, typed, word]);

  return (
    <span
      className={styles.slot}
      style={{ left: `${left}%`, top: `${top}%` }}
    >
      <span className={styles.text}>{typed}</span>
      <span className={styles.caret} />
    </span>
  );
}

interface Props {
  /** How many typing slots. Default 7 - sparse enough to feel intentional. */
  count?: number;
}

export function TypingField({ count = 7 }: Props) {
  // Position slots in a non-overlapping-ish scatter on the right half so the
  // CTA copy on the left stays readable. Computed once per mount.
  const slots = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: rand(40, 88),
        top: rand(10, 84),
        startDelay: i * 220 + rand(0, 600),
      })),
    [count],
  );

  return (
    <div className={styles.wrap} aria-hidden>
      {slots.map((s, i) => (
        <Slot key={i} left={s.left} top={s.top} startDelay={s.startDelay} />
      ))}
    </div>
  );
}
