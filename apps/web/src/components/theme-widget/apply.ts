/**
 * Side-effecting "apply" functions used by the theme widget. Each one writes
 * a single concern (CSS variable, data attribute, custom event) to the
 * document root in response to a setting change.
 *
 * Kept here so the widget itself stays a thin layer of `usePersistedSetting`
 * bindings + JSX.
 */

import { FONTS, type Align, type CaretStyle, type Density, type FontId, type MaxLines } from './config';
import type { PassageDifficulty } from '../../lib/wordDifficulty';

const root = () => document.documentElement;

export function applyMaxLines(value: MaxLines) {
  if (value === 'full') {
    root().setAttribute('data-passage-lines', 'full');
    root().style.removeProperty('--tr-passage-max-lines');
    return;
  }
  root().removeAttribute('data-passage-lines');
  root().style.setProperty('--tr-passage-max-lines', String(value));
}

export function applyTextSize(px: number) {
  root().style.setProperty('--tr-text-passage', `${px}px`);
}

export function applyDensity(value: Density) {
  if (value === 'default') root().removeAttribute('data-density');
  else root().setAttribute('data-density', value);
}

export function applyCaretStyle(value: CaretStyle) {
  root().setAttribute('data-caret', value);
}

export function applyAlign(value: Align) {
  root().style.setProperty('--tr-passage-align', value);
  root().style.setProperty(
    '--tr-passage-align-last',
    value === 'justify' ? 'justify' : 'auto',
  );
}

export function applyFont(fontId: FontId) {
  const f = FONTS.find((x) => x.id === fontId) ?? FONTS[0]!;
  root().style.setProperty('--tr-font-passage', f.stack);
}

export function applyWordDifficulty(value: PassageDifficulty) {
  root().dataset.wordDifficulty = value;
  window.dispatchEvent(
    new CustomEvent('tr:word-difficulty-change', { detail: { difficulty: value } }),
  );
}
