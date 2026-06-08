import type { Align } from './config';

export function AlignIcon({ kind }: { kind: Align }) {
  const rows: Record<Align, Array<{ x: number; w: number }>> = {
    left: [{ x: 1, w: 12 }, { x: 1, w: 8 }, { x: 1, w: 11 }, { x: 1, w: 6 }],
    center: [{ x: 1, w: 12 }, { x: 3, w: 8 }, { x: 2.5, w: 11 }, { x: 4, w: 6 }],
    right: [{ x: 1, w: 12 }, { x: 5, w: 8 }, { x: 2, w: 11 }, { x: 7, w: 6 }],
    justify: [{ x: 1, w: 12 }, { x: 1, w: 12 }, { x: 1, w: 12 }, { x: 1, w: 12 }],
  };
  const lines = rows[kind];
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      {lines.map((l, i) => (
        <rect
          key={i}
          x={l.x}
          y={2 + i * 3}
          width={l.w}
          height={1.2}
          rx={0.5}
          fill="currentColor"
        />
      ))}
    </svg>
  );
}

export function LockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
      <rect x="3" y="7" width="10" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" />
    </svg>
  );
}
