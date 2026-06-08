/**
 * Live preview pane for the theme editor. Renders mock typing rows, stats,
 * surface swatches, semantic chips, and CTA buttons so every token has
 * visible context as the user edits.
 */

import { Panel } from '../../components/panel';
import type { ThemeTokens } from '../../lib/api';
import {
  PreviewChip,
  PreviewLine,
  PreviewStat,
  RaceCaret,
  SelfCaret,
  SurfaceSwatch,
  Underlined,
} from './previewParts';
import styles from './ThemeEditor.module.css';

export function PreviewPane({ tokens }: { tokens: ThemeTokens }) {
  return (
    <section className={styles.preview}>
      <Panel className={styles.previewPanel}>
        <div className={styles.previewMeta}>
          <span>preview</span>
          <span className={styles.previewMode}>every token, once</span>
        </div>

        {/* Typing rows: one labeled row per character-color treatment, so
            each token has clear context and there's no caret pile-up. */}
        <div className={styles.previewRows}>
          <PreviewLine label="solo" tokens={tokens}>
            <span style={{ color: tokens.fg }}>type</span>{' '}
            <span style={{ color: tokens.fg }}>fast</span>{' '}
            <Underlined color={tokens.error}>typ</Underlined>{' '}
            <SelfCaret color={tokens.accent} />
            <span style={{ color: tokens.fgDim }}>real and quiet.</span>
          </PreviewLine>

          <PreviewLine label="vs opponent" tokens={tokens}>
            <span style={{ color: tokens.fg }}>race</span>{' '}
            <SelfCaret color={tokens.accent} />
            <span style={{ color: tokens.opponent }}>side by side</span>{' '}
            <RaceCaret color={tokens.opponent} />
            <span style={{ color: tokens.fgDim }}>through the line.</span>
          </PreviewLine>

          <PreviewLine label="vs ghost" tokens={tokens}>
            <span style={{ color: tokens.fg }}>chase</span>{' '}
            <SelfCaret color={tokens.accent} />
            <span style={{ color: tokens.ghost }}>your best run</span>{' '}
            <RaceCaret color={tokens.ghost} dimmed />
            <span style={{ color: tokens.fgDim }}>and pass it.</span>
          </PreviewLine>
        </div>

        {/* Stats strip: live numbers grouped by who they describe. */}
        <div className={styles.previewStats} style={{ borderTop: `1px solid ${tokens.border}` }}>
          <PreviewStat label="wpm"      value="142"   fg={tokens.fg}       muted={tokens.fgMuted} />
          <PreviewStat label="acc"      value="97.4%" fg={tokens.fg}       muted={tokens.fgMuted} />
          <PreviewStat label="time"     value="00:42" fg={tokens.fg}       muted={tokens.fgMuted} />
          <PreviewStat label="opponent" value="138"   fg={tokens.opponent} muted={tokens.fgMuted} />
          <PreviewStat label="ghost"    value="129"   fg={tokens.ghost}    muted={tokens.fgMuted} />
        </div>

        {/* Surface stack: bg → surface → surface2 → surface3 side-by-side. */}
        <div className={styles.previewSurfaces} style={{ borderTop: `1px solid ${tokens.border}` }}>
          <span className={styles.previewRowLabel} style={{ color: tokens.fgMuted }}>surfaces</span>
          <div className={styles.previewSurfaceStack}>
            <SurfaceSwatch label="bg"        bg={tokens.bg}       fg={tokens.fg} border={tokens.border} />
            <SurfaceSwatch label="surface"   bg={tokens.surface}  fg={tokens.fg} border={tokens.border} />
            <SurfaceSwatch label="surface 2" bg={tokens.surface2} fg={tokens.fg} border={tokens.border} />
            <SurfaceSwatch label="surface 3" bg={tokens.surface3} fg={tokens.fg} border={tokens.borderStrong} />
          </div>
        </div>

        {/* Semantic chips: success / warning / error so tints don't compete
            with the typing colours. */}
        <div className={styles.previewChips} style={{ borderTop: `1px solid ${tokens.border}` }}>
          <span className={styles.previewRowLabel} style={{ color: tokens.fgMuted }}>semantic</span>
          <div className={styles.previewChipsRow}>
            <PreviewChip label="saved"   color={tokens.success}  border={tokens.border} />
            <PreviewChip label="caution" color={tokens.warning}  border={tokens.border} />
            <PreviewChip label="failed"  color={tokens.error}    border={tokens.border} />
          </div>
        </div>

        {/* CTA buttons: primary (accent) and secondary (surface 2). */}
        <div className={styles.previewActions} style={{ borderTop: `1px solid ${tokens.border}` }}>
          <button
            className={styles.previewBtnPrimary}
            style={{ background: tokens.accent, color: tokens.bg }}
          >
            Start typing →
          </button>
          <button
            className={styles.previewBtn}
            style={{
              background: tokens.surface2,
              color: tokens.fg,
              boxShadow: `inset 0 0 0 1px ${tokens.border}`,
            }}
          >
            Challenge a friend
          </button>
        </div>
      </Panel>
    </section>
  );
}
