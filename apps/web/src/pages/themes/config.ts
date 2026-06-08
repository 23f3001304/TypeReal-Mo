/**
 * Static config for the theme editor: default palette, the form fields and
 * their groupings, and the live CSS-variable map that mirrors edits onto
 * the document root.
 */

import type { ThemeTokens } from '../../lib/api';

export const DEFAULT_TOKENS: ThemeTokens = {
  bg: '#0c0c0d', surface: '#131316', surface2: '#1a1a1f', surface3: '#22222a',
  fg: '#e8e8ea', fgMuted: '#8a8a92', fgDim: '#44444a',
  border: '#25252c', borderStrong: '#3a3a44',
  accent: '#d97757', success: '#7cb88a', error: '#e06464',
  warning: '#d4a056', opponent: '#5b8cff', ghost: '#a96bff',
};

export interface FieldDef {
  key: keyof ThemeTokens;
  label: string;
  group: 'surfaces' | 'text' | 'borders' | 'semantic';
}

export const FIELDS: FieldDef[] = [
  { key: 'bg',           label: 'Background',  group: 'surfaces' },
  { key: 'surface',      label: 'Surface',     group: 'surfaces' },
  { key: 'surface2',     label: 'Surface 2',   group: 'surfaces' },
  { key: 'surface3',     label: 'Surface 3',   group: 'surfaces' },
  { key: 'fg',           label: 'Foreground',  group: 'text' },
  { key: 'fgMuted',      label: 'Muted',       group: 'text' },
  { key: 'fgDim',        label: 'Dim',         group: 'text' },
  { key: 'border',       label: 'Border',      group: 'borders' },
  { key: 'borderStrong', label: 'Strong',      group: 'borders' },
  { key: 'accent',       label: 'Accent',      group: 'semantic' },
  { key: 'success',      label: 'Success',     group: 'semantic' },
  { key: 'error',        label: 'Error',       group: 'semantic' },
  { key: 'warning',      label: 'Warning',     group: 'semantic' },
  { key: 'opponent',     label: 'Opponent',    group: 'semantic' },
  { key: 'ghost',        label: 'Ghost',       group: 'semantic' },
];

export const GROUPS: { id: FieldDef['group']; title: string }[] = [
  { id: 'surfaces', title: 'Surfaces' },
  { id: 'text',     title: 'Text' },
  { id: 'borders',  title: 'Borders' },
  { id: 'semantic', title: 'Semantic' },
];

export const CSS_VAR_MAP: Record<keyof ThemeTokens, string> = {
  bg: '--tr-color-bg',
  surface: '--tr-color-surface',
  surface2: '--tr-color-surface-2',
  surface3: '--tr-color-surface-3',
  fg: '--tr-color-fg',
  fgMuted: '--tr-color-fg-muted',
  fgDim: '--tr-color-fg-dim',
  border: '--tr-color-border',
  borderStrong: '--tr-color-border-strong',
  accent: '--tr-color-accent',
  success: '--tr-color-success',
  error: '--tr-color-error',
  warning: '--tr-color-warning',
  opponent: '--tr-color-opponent',
  ghost: '--tr-color-ghost',
};
