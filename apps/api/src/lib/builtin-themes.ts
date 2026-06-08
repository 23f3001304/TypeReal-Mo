/**
 * The 6 built-in themes shipped with TypeReal (working doc §9.5 + design lang §2).
 * The actual CSS variables live in apps/web/src/styles/tokens.css; this catalog
 * is what the API hands to the frontend so the themes panel + future theme
 * editor have one source of truth for swatches and metadata.
 */

export interface ThemeTokens {
  bg: string;
  surface: string;
  surface2: string;
  surface3: string;
  fg: string;
  fgMuted: string;
  fgDim: string;
  border: string;
  borderStrong: string;
  accent: string;
  success: string;
  error: string;
  warning: string;
  opponent: string;
  ghost: string;
}

export interface BuiltInTheme {
  id: string;
  name: string;
  tag: string;
  tokens: ThemeTokens;
}

export const BUILT_IN_THEMES: BuiltInTheme[] = [
  {
    id: 'default',
    name: 'Default',
    tag: 'dark · house',
    tokens: {
      bg: '#0c0c0d', surface: '#131316', surface2: '#1a1a1f', surface3: '#22222a',
      fg: '#e8e8ea', fgMuted: '#8a8a92', fgDim: '#44444a',
      border: '#25252c', borderStrong: '#3a3a44',
      accent: '#d97757', success: '#7cb88a', error: '#e06464',
      warning: '#d4a056', opponent: '#5b8cff', ghost: '#a96bff',
    },
  },
  {
    id: 'paper',
    name: 'Paper',
    tag: 'light · editorial',
    tokens: {
      bg: '#fafaf7', surface: '#f2f2ed', surface2: '#e8e8e2', surface3: '#dededa',
      fg: '#1a1a1c', fgMuted: '#6a6a72', fgDim: '#b8b8b8',
      border: '#d8d8d2', borderStrong: '#b8b8b0',
      accent: '#c25a3e', success: '#4a8b5c', error: '#c23838',
      warning: '#a87830', opponent: '#3565d4', ghost: '#7c3aed',
    },
  },
  {
    id: 'solar-dusk',
    name: 'Solar Dusk',
    tag: 'dark · warm',
    tokens: {
      bg: '#1a1410', surface: '#221a14', surface2: '#2c2218', surface3: '#382a1e',
      fg: '#e8d4b8', fgMuted: '#8a7560', fgDim: '#4a3d2e',
      border: '#3a2d22', borderStrong: '#5a4530',
      accent: '#ff8c42', success: '#9bc88a', error: '#e84545',
      warning: '#d4a056', opponent: '#6b9eff', ghost: '#c388ff',
    },
  },
  {
    id: 'carbon',
    name: 'Carbon',
    tag: 'dark · monochrome',
    tokens: {
      bg: '#0a0a0a', surface: '#131313', surface2: '#1c1c1c', surface3: '#262626',
      fg: '#e8e8e8', fgMuted: '#8a8a8a', fgDim: '#444444',
      border: '#262626', borderStrong: '#3a3a3a',
      accent: '#b8b8b8', success: '#a0a0a0', error: '#c25a3e',
      warning: '#909090', opponent: '#6a6a6a', ghost: '#9a9a9a',
    },
  },
  {
    id: 'plasma',
    name: 'Plasma',
    tag: 'dark · high-contrast',
    tokens: {
      bg: '#08080c', surface: '#15151c', surface2: '#1d1d28', surface3: '#282834',
      fg: '#f0f0f5', fgMuted: '#909098', fgDim: '#3a3a48',
      border: '#2a2a36', borderStrong: '#44445a',
      accent: '#e83cc4', success: '#6ee7b7', error: '#ff6b8a',
      warning: '#ffb84c', opponent: '#4dd6ff', ghost: '#b07cff',
    },
  },
  {
    id: 'forest',
    name: 'Forest',
    tag: 'dark · desaturated',
    tokens: {
      bg: '#0d130e', surface: '#161e18', surface2: '#1d2820', surface3: '#263128',
      fg: '#d8e0d6', fgMuted: '#7a8a78', fgDim: '#404a40',
      border: '#28332a', borderStrong: '#3d4d3f',
      accent: '#7aa088', success: '#8fb89c', error: '#c47878',
      warning: '#b8a878', opponent: '#6890b8', ghost: '#9b86c4',
    },
  },
];
