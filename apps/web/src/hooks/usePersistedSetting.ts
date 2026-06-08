import { useEffect, useState } from 'react';

/**
 * `usePersistedSetting` — a `useState` that
 *  1. seeds itself from `localStorage` (via `parse`),
 *  2. writes the serialised value back on every change,
 *  3. runs `apply` so DOM side-effects (CSS variables, `data-*` attributes,
 *     custom events) happen in lock-step with the value.
 *
 * This collapses the `useState` + matching `useEffect` pair that the theme
 * widget used to repeat for every preference (~9 copies, ~80 lines).
 */
export function usePersistedSetting<T>(
  storageKey: string,
  fallback: T,
  options: {
    parse: (raw: string) => T | null;
    serialize?: (value: T) => string;
    apply?: (value: T) => void;
  },
): [T, (next: T) => void] {
  const { parse, serialize = String, apply } = options;

  const [value, setValue] = useState<T>(() => {
    if (typeof window === 'undefined') return fallback;
    const raw = localStorage.getItem(storageKey);
    if (raw === null) return fallback;
    const parsed = parse(raw);
    return parsed ?? fallback;
  });

  useEffect(() => {
    apply?.(value);
    if (typeof window === 'undefined') return;
    localStorage.setItem(storageKey, serialize(value));
    // `apply` and `serialize` are expected to be stable references; if a
    // caller closes over fresh state inside them they should memoise.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, storageKey]);

  return [value, setValue];
}

/** Parse a string that must be one of a fixed set of literals. */
export function parseOneOf<T extends string>(allowed: readonly T[]) {
  return (raw: string): T | null =>
    (allowed as readonly string[]).includes(raw) ? (raw as T) : null;
}

/** Parse a number constrained to a finite range. */
export function parseNumberIn(min: number, max: number) {
  return (raw: string): number | null => {
    const n = Number(raw);
    return Number.isFinite(n) && n >= min && n <= max ? n : null;
  };
}
