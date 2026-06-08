import { WORD_DIFFICULTY_STORAGE_KEY } from '../../lib/wordDifficulty';

export type ThemeId =
  | 'default'
  | 'paper'
  | 'solar-dusk'
  | 'carbon'
  | 'plasma'
  | 'forest';

export type Density = 'compact' | 'default' | 'spacious';
export type CaretStyle = 'smooth' | 'instant';
export type Align = 'left' | 'center' | 'right' | 'justify';
export type FontId =
  | 'jetbrains-mono'
  | 'ibm-plex-mono'
  | 'fira-code'
  | 'roboto-mono'
  | 'inter'
  | 'system-mono';

export type MaxLines = (typeof MAX_LINES_OPTIONS)[number];
export type WidgetTourTab = 'theme' | 'surface';

export interface FontDef {
  id: FontId;
  name: string;
  stack: string;
}

export interface ThemeDef {
  id: ThemeId;
  name: string;
  tag: string;
  swatches: [string, string, string, string];
}

export const FONTS: FontDef[] = [
  { id: 'jetbrains-mono', name: 'JetBrains Mono', stack: `'JetBrains Mono', ui-monospace, 'SF Mono', monospace` },
  { id: 'ibm-plex-mono', name: 'IBM Plex Mono', stack: `'IBM Plex Mono', ui-monospace, 'SF Mono', monospace` },
  { id: 'fira-code', name: 'Fira Code', stack: `'Fira Code', ui-monospace, 'SF Mono', monospace` },
  { id: 'roboto-mono', name: 'Roboto Mono', stack: `'Roboto Mono', ui-monospace, 'SF Mono', monospace` },
  { id: 'inter', name: 'Inter', stack: `'Inter', ui-sans-serif, system-ui, sans-serif` },
  { id: 'system-mono', name: 'System mono', stack: `ui-monospace, 'SF Mono', Menlo, Consolas, monospace` },
];

export const THEMES: ThemeDef[] = [
  { id: 'default', name: 'Default', tag: 'dark · house', swatches: ['#0c0c0d', '#131316', '#e8e8ea', '#d97757'] },
  { id: 'paper', name: 'Paper', tag: 'light · editorial', swatches: ['#fafaf7', '#f2f2ed', '#1a1a1c', '#c25a3e'] },
  { id: 'solar-dusk', name: 'Solar Dusk', tag: 'dark · warm', swatches: ['#1a1410', '#221a14', '#e8d4b8', '#ff8c42'] },
  { id: 'carbon', name: 'Carbon', tag: 'dark · monochrome', swatches: ['#0a0a0a', '#131313', '#e8e8e8', '#b8b8b8'] },
  { id: 'plasma', name: 'Plasma', tag: 'dark · high-contrast', swatches: ['#08080c', '#15151c', '#f0f0f5', '#e83cc4'] },
  { id: 'forest', name: 'Forest', tag: 'dark · desaturated', swatches: ['#0d130e', '#161e18', '#d8e0d6', '#7aa088'] },
];

export const STORAGE = {
  theme: 'tr_theme',
  textSize: 'tr_text_size',
  density: 'tr_density',
  caretStyle: 'tr_caret_style',
  align: 'tr_align',
  font: 'tr_font',
  maxLines: 'tr_max_lines',
  wordDifficulty: WORD_DIFFICULTY_STORAGE_KEY,
} as const;

export const DEFAULT_TEXT_SIZE = 26;
export const MIN_TEXT_SIZE = 18;
export const MAX_TEXT_SIZE = 40;
export const DEFAULT_MAX_LINES = 3;
export const MAX_LINES_OPTIONS = [2, 3, 4, 5, 'full'] as const;
