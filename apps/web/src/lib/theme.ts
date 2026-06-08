import type { ThemeTokens } from './api';

/**
 * Maps theme-token keys to their CSS variable names. The web app's
 * tokens.css defines defaults; setting these inline on <html> overrides
 * whatever the active `data-theme` rule would have applied.
 */
export const TOKEN_VARS: Record<keyof ThemeTokens, string> = {
  bg:           '--tr-color-bg',
  surface:      '--tr-color-surface',
  surface2:     '--tr-color-surface-2',
  surface3:     '--tr-color-surface-3',
  fg:           '--tr-color-fg',
  fgMuted:      '--tr-color-fg-muted',
  fgDim:        '--tr-color-fg-dim',
  border:       '--tr-color-border',
  borderStrong: '--tr-color-border-strong',
  accent:       '--tr-color-accent',
  success:      '--tr-color-success',
  error:        '--tr-color-error',
  warning:      '--tr-color-warning',
  opponent:     '--tr-color-opponent',
  ghost:        '--tr-color-ghost',
};

const TOKEN_KEYS = Object.keys(TOKEN_VARS) as (keyof ThemeTokens)[];

/** Write every token of the theme to <html> as a CSS variable. */
export function applyThemeTokens(tokens: ThemeTokens) {
  const root = document.documentElement;
  for (const k of TOKEN_KEYS) {
    root.style.setProperty(TOKEN_VARS[k], tokens[k]);
  }
}

/** Remove the inline token overrides - falls back to the active data-theme. */
export function clearThemeTokens() {
  const root = document.documentElement;
  for (const k of TOKEN_KEYS) {
    root.style.removeProperty(TOKEN_VARS[k]);
  }
}
