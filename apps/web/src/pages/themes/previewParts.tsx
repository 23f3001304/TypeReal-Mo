/**
 * Small presentational pieces for the theme editor's live preview pane.
 * They render a realistic typing-surface mock so the editor can show how
 * each token actually looks in context.
 */

import type { ReactNode } from 'react';
import styles from './ThemeEditor.module.css';

export function ColorRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className={styles.colorRow}>
      <label className={styles.colorLabel}>{label}</label>
      <div className={styles.colorControl}>
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={styles.colorPicker}
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={styles.colorHex}
          maxLength={9}
        />
      </div>
    </div>
  );
}

export function PreviewStat({
  label,
  value,
  fg,
  muted,
}: {
  label: string;
  value: string;
  fg: string;
  muted: string;
}) {
  return (
    <div className={styles.previewStat}>
      <div className={styles.previewStatValue} style={{ color: fg }}>{value}</div>
      <div className={styles.previewStatLabel} style={{ color: muted }}>{label}</div>
    </div>
  );
}

export function PreviewChip({
  label,
  color,
  border,
}: {
  label: string;
  color: string;
  border: string;
}) {
  return (
    <span
      className={styles.previewChip}
      style={{
        color,
        background: `color-mix(in srgb, ${color} 12%, transparent)`,
        boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${color} 40%, ${border})`,
      }}
    >
      <span
        className={styles.previewChipDot}
        style={{ background: color }}
        aria-hidden
      />
      {label}
    </span>
  );
}

/** A labeled typing-surface line. Reusable across the race-mode rows. */
export function PreviewLine({
  label,
  tokens,
  children,
}: {
  label: string;
  tokens: { fgMuted: string };
  children: ReactNode;
}) {
  return (
    <div className={styles.previewLine}>
      <span className={styles.previewRowLabel} style={{ color: tokens.fgMuted }}>
        {label}
      </span>
      <div className={styles.previewLineText}>{children}</div>
    </div>
  );
}

/**
 * Mistyped char with a clearly-visible underline. Thickness is forced so
 * the error treatment doesn't disappear on a single character.
 */
export function Underlined({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span
      style={{
        color,
        textDecoration: 'underline',
        textDecorationColor: color,
        textDecorationThickness: '2px',
        textUnderlineOffset: '4px',
      }}
    >
      {children}
    </span>
  );
}

/** The user's accent-coloured caret. */
export function SelfCaret({ color }: { color: string }) {
  return (
    <span
      style={{
        display: 'inline-block',
        width: '2px',
        height: '1.2em',
        background: color,
        verticalAlign: 'middle',
        marginInline: '1px',
        borderRadius: '1px',
      }}
      aria-hidden
    />
  );
}

/**
 * Opponent / ghost caret with a matching dot marker on top, mirroring the
 * live duel/ghost surface. `dimmed` toggles the ghost's softer presence.
 */
export function RaceCaret({ color, dimmed = false }: { color: string; dimmed?: boolean }) {
  return (
    <span
      style={{
        position: 'relative',
        display: 'inline-block',
        width: '2px',
        height: '1.2em',
        background: color,
        verticalAlign: 'middle',
        marginInline: '1px',
        borderRadius: '1px',
        opacity: dimmed ? 0.7 : 1,
      }}
      aria-hidden
    >
      <span
        style={{
          position: 'absolute',
          top: '-4px',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '6px',
          height: '6px',
          borderRadius: '50%',
          background: color,
        }}
      />
    </span>
  );
}

/**
 * Labeled surface-step swatch for the bg → surface → surface2 → surface3
 * stack so each step is visible side-by-side.
 */
export function SurfaceSwatch({
  label,
  bg,
  fg,
  border,
}: {
  label: string;
  bg: string;
  fg: string;
  border: string;
}) {
  return (
    <span
      className={styles.previewSurfaceSwatch}
      style={{
        background: bg,
        color: fg,
        boxShadow: `inset 0 0 0 1px ${border}`,
      }}
    >
      {label}
    </span>
  );
}
