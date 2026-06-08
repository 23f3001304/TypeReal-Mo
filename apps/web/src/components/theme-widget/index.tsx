import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, type Variants } from 'framer-motion';
import { api, type UserTheme } from '../../lib/api';
import { useIsMobile } from '../../hooks/useIsMobile';
import { usePersistedSetting, parseOneOf, parseNumberIn } from '../../hooks/usePersistedSetting';
import { applyThemeTokens, clearThemeTokens } from '../../lib/theme';
import {
  WORD_DIFFICULTIES,
  type PassageDifficulty,
} from '../../lib/wordDifficulty';
import {
  DEFAULT_MAX_LINES,
  DEFAULT_TEXT_SIZE,
  FONTS,
  MAX_LINES_OPTIONS,
  MAX_TEXT_SIZE,
  MIN_TEXT_SIZE,
  STORAGE,
  THEMES,
  type Align,
  type CaretStyle,
  type Density,
  type FontId,
  type MaxLines,
  type ThemeId,
  type WidgetTourTab,
} from './config';
import {
  applyAlign,
  applyCaretStyle,
  applyDensity,
  applyFont,
  applyMaxLines,
  applyTextSize,
  applyWordDifficulty,
} from './apply';
import { AlignIcon, LockIcon } from './icons';
import { SettingRow, Segment } from './SettingRow';
import styles from './styles.module.css';

export type { ThemeId } from './config';

interface Props {
  /** Logged-in users get the custom-theme entry unlocked. Default false. */
  isLoggedIn?: boolean;
  /** Position of the floating widget. Default 'bottom-right'. */
  position?: 'bottom-right' | 'top-right';
}

const panelVariants: Variants = {
  hidden: { opacity: 0, scale: 0.92, y: 12 },
  visible: {
    opacity: 1, scale: 1, y: 0,
    transition: {
      type: 'spring', stiffness: 320, damping: 26, mass: 0.7,
      when: 'beforeChildren', staggerChildren: 0.035,
    },
  },
  exit: {
    opacity: 0, scale: 0.95, y: 8,
    transition: { duration: 0.15, ease: [0.2, 0, 0, 1] },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 380, damping: 28 } },
};

const ALIGN_OPTIONS:   readonly Align[]      = ['left', 'center', 'right', 'justify'];
const DENSITY_OPTIONS: readonly Density[]    = ['compact', 'default', 'spacious'];
const CARET_OPTIONS:   readonly CaretStyle[] = ['smooth', 'instant'];

const parseTheme  = parseOneOf(THEMES.map((t) => t.id) as readonly ThemeId[]);
const parseMaxLn  = (raw: string): MaxLines | null => {
  if (raw === 'full') return 'full';
  const n = Number(raw);
  return (MAX_LINES_OPTIONS as readonly (number | string)[]).includes(n)
    ? (n as Exclude<MaxLines, 'full'>)
    : null;
};

export function ThemeWidget({
  isLoggedIn = false,
  position = 'bottom-right',
}: Props) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'theme' | 'surface'>('theme');

  // ---- theme id (built-in vs user-saved) --------------------------------
  // Built-in theme ids are short slugs; user theme ids are cuids. We store
  // whichever id is active under STORAGE.theme and route to one of two apply
  // paths in the effect below.
  const [theme, setTheme] = usePersistedSetting<ThemeId>(STORAGE.theme, 'default', { parse: parseTheme });
  const [userThemeId, setUserThemeId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE.theme);
    return raw && !THEMES.some((t) => t.id === raw) ? raw : null;
  });
  const [userThemes, setUserThemes] = useState<UserTheme[]>([]);

  // ---- surface settings --------------------------------------------------
  const [maxLines,       setMaxLines]       = usePersistedSetting<MaxLines>(STORAGE.maxLines, DEFAULT_MAX_LINES, { parse: parseMaxLn, apply: applyMaxLines });
  const [textSize,       setTextSize]       = usePersistedSetting(STORAGE.textSize, DEFAULT_TEXT_SIZE, { parse: parseNumberIn(MIN_TEXT_SIZE, MAX_TEXT_SIZE), apply: applyTextSize });
  const [density,        setDensity]        = usePersistedSetting<Density>(STORAGE.density, 'default', { parse: parseOneOf(DENSITY_OPTIONS), apply: applyDensity });
  const [caretStyle,     setCaretStyle]     = usePersistedSetting<CaretStyle>(STORAGE.caretStyle, 'smooth', { parse: parseOneOf(CARET_OPTIONS), apply: applyCaretStyle });
  const [align,          setAlign]          = usePersistedSetting<Align>(STORAGE.align, 'left', { parse: parseOneOf(ALIGN_OPTIONS), apply: applyAlign });
  const [fontId,         setFontId]         = usePersistedSetting<FontId>(STORAGE.font, 'jetbrains-mono', { parse: parseOneOf(FONTS.map((f) => f.id) as readonly FontId[]), apply: applyFont });
  const [wordDifficulty, setWordDifficulty] = usePersistedSetting<PassageDifficulty>(STORAGE.wordDifficulty, 'medium', { parse: parseOneOf(WORD_DIFFICULTIES), apply: applyWordDifficulty });

  const wrapRef = useRef<HTMLDivElement | null>(null);

  // Fetch user themes when signed in (once per session).
  useEffect(() => {
    if (!isLoggedIn) return;
    let cancelled = false;
    api.myThemes()
      .then((res) => { if (!cancelled) setUserThemes(res.themes); })
      .catch(() => { /* anonymous-friendly silent fail */ });
    return () => { cancelled = true; };
  }, [isLoggedIn]);

  // Apply the selected theme: built-ins via `<html data-theme>`, user-saved
  // themes via inline CSS variables. Persisted id is whichever is active.
  useEffect(() => {
    if (userThemeId) {
      const found = userThemes.find((t) => t.id === userThemeId);
      if (!found) return; // wait for fetch
      document.documentElement.removeAttribute('data-theme');
      applyThemeTokens(found.tokens);
      localStorage.setItem(STORAGE.theme, userThemeId);
      return;
    }
    clearThemeTokens();
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE.theme, theme);
  }, [theme, userThemeId, userThemes]);

  // Tutorial / external triggers.
  useEffect(() => {
    const openForTour = (event: Event) => {
      const detail = (event as CustomEvent<{ tab?: WidgetTourTab }>).detail;
      if (detail?.tab) setTab(detail.tab);
      setOpen(true);
    };
    const closeForTour = () => setOpen(false);

    window.addEventListener('tr:theme-widget-open', openForTour);
    window.addEventListener('tr:theme-widget-close', closeForTour);
    window.addEventListener('tr:theme-widget-tab', openForTour);
    return () => {
      window.removeEventListener('tr:theme-widget-open', openForTour);
      window.removeEventListener('tr:theme-widget-close', closeForTour);
      window.removeEventListener('tr:theme-widget-tab', openForTour);
    };
  }, []);

  // Close on outside click + Esc.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const current = THEMES.find((t) => t.id === theme) ?? THEMES[0]!;
  const resetSurfaceDefaults = () => {
    setTextSize(DEFAULT_TEXT_SIZE);
    setDensity('default');
    setCaretStyle('smooth');
    setAlign('left');
    setFontId('jetbrains-mono');
    setMaxLines(DEFAULT_MAX_LINES);
    setWordDifficulty('medium');
  };

  return (
    <div ref={wrapRef} className={styles.wrap} data-position={position}>
      <AnimatePresence>
        {open && (
          <motion.div
            className={styles.panel}
            variants={panelVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            layout="size"
            transition={{
              layout: { duration: 0.36, ease: [0.22, 1, 0.36, 1] },
            }}
            role="dialog"
            aria-label="Theme & surface settings"
            data-tour="theme-widget-panel"
          >
            <motion.div className={styles.tabRow} variants={itemVariants}>
              <div className={styles.tabPills} data-tour="theme-widget-tabs">
                {(['theme', 'surface'] as const).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={`${styles.tabBtn} ${tab === id ? styles.tabBtnActive : ''}`}
                    aria-pressed={tab === id}
                    data-tour={`theme-widget-tab-${id}`}
                  >
                    {id}
                  </button>
                ))}
              </div>
              <span className={styles.currentName}>
                {tab === 'theme' ? current.name : `${textSize}px · ${wordDifficulty}`}
              </span>
            </motion.div>

            <AnimatePresence mode="popLayout" initial={false}>
              {tab === 'theme' ? (
                <ThemePane
                  theme={theme}
                  userThemeId={userThemeId}
                  userThemes={userThemes}
                  isMobile={isMobile}
                  isLoggedIn={isLoggedIn}
                  onPickBuiltIn={(t) => { setUserThemeId(null); setTheme(t); }}
                  onPickUser={(id) => setUserThemeId(id)}
                />
              ) : (
                <SurfacePane
                  textSize={textSize}      onTextSize={setTextSize}
                  align={align}            onAlign={setAlign}
                  density={density}        onDensity={setDensity}
                  maxLines={maxLines}      onMaxLines={setMaxLines}
                  caretStyle={caretStyle}  onCaretStyle={setCaretStyle}
                  wordDifficulty={wordDifficulty} onWordDifficulty={setWordDifficulty}
                  fontId={fontId}          onFontId={setFontId}
                  onResetAll={resetSurfaceDefaults}
                />
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        className={styles.trigger}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? 'Close theme picker' : 'Open theme picker'}
        data-tour="theme-widget-toggle"
        whileTap={{ scale: 0.94 }}
        animate={{ rotate: open ? 45 : 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 22 }}
      >
        <div className={styles.triggerSwatches}>
          {current.swatches.slice(0, 4).map((c, i) => (
            <span key={i} className={styles.triggerSwatch} style={{ background: c }} />
          ))}
        </div>
      </motion.button>
    </div>
  );
}

/* ----------------------------------------------------------------------- */

interface ThemePaneProps {
  theme: ThemeId;
  userThemeId: string | null;
  userThemes: UserTheme[];
  isMobile: boolean;
  isLoggedIn: boolean;
  onPickBuiltIn: (id: ThemeId) => void;
  onPickUser: (id: string) => void;
}

function ThemePane({
  theme, userThemeId, userThemes, isMobile, isLoggedIn,
  onPickBuiltIn, onPickUser,
}: ThemePaneProps) {
  return (
    <motion.div
      key="theme-pane"
      className={styles.pane}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ opacity: { duration: 0.28, ease: [0.22, 1, 0.36, 1] } }}
    >
      <div className={styles.grid} data-tour="theme-widget-themes">
        {THEMES.map((t) => {
          const active = !userThemeId && t.id === theme;
          return (
            <button
              key={t.id}
              className={`${styles.card} ${active ? styles.cardActive : ''}`}
              onClick={() => onPickBuiltIn(t.id)}
              type="button"
              aria-label={`Switch to ${t.name}`}
              aria-pressed={active}
            >
              <div className={styles.swatches}>
                {t.swatches.map((c) => (
                  <span key={c} className={styles.swatch} style={{ background: c }} />
                ))}
              </div>
              <span className={styles.cardName}>{t.name}</span>
            </button>
          );
        })}
      </div>

      {isLoggedIn && userThemes.length > 0 && (
        <>
          <div className={styles.subhead}>
            <span className={styles.subheadLabel}>yours</span>
          </div>
          <div className={styles.grid}>
            {userThemes.map((t) => {
              const active = userThemeId === t.id;
              return (
                <button
                  key={t.id}
                  className={`${styles.card} ${active ? styles.cardActive : ''}`}
                  onClick={() => onPickUser(t.id)}
                  type="button"
                  aria-label={`Switch to ${t.name}`}
                  aria-pressed={active}
                >
                  <div className={styles.swatches}>
                    {[t.tokens.bg, t.tokens.surface, t.tokens.fg, t.tokens.accent].map((c, i) => (
                      <span key={i} className={styles.swatch} style={{ background: c }} />
                    ))}
                  </div>
                  <span className={styles.cardName}>{t.name}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {isMobile && isLoggedIn ? (
        <div
          className={`${styles.lockedRow} ${styles.lockedRowDisabled}`}
          aria-disabled="true"
        >
          <span className={styles.lockedIcon}><LockIcon /></span>
          <span className={styles.lockedText}>Theme editor is desktop only</span>
          <span className={styles.lockedLink}>desktop</span>
        </div>
      ) : (
        <Link
          to={isLoggedIn ? '/themes/editor' : '/signup'}
          className={styles.lockedRow}
        >
          <span className={styles.lockedIcon}><LockIcon /></span>
          <span className={styles.lockedText}>
            {isLoggedIn ? 'Build your own palette + font' : 'Sign in to design your own'}
          </span>
          <span className={styles.lockedLink}>
            {isLoggedIn ? 'Editor →' : 'Sign up →'}
          </span>
        </Link>
      )}
    </motion.div>
  );
}

/* ----------------------------------------------------------------------- */

interface SurfacePaneProps {
  textSize: number;                   onTextSize: (n: number) => void;
  align: Align;                       onAlign: (a: Align) => void;
  density: Density;                   onDensity: (d: Density) => void;
  maxLines: MaxLines;                 onMaxLines: (n: MaxLines) => void;
  caretStyle: CaretStyle;             onCaretStyle: (c: CaretStyle) => void;
  wordDifficulty: PassageDifficulty;  onWordDifficulty: (w: PassageDifficulty) => void;
  fontId: FontId;                     onFontId: (id: FontId) => void;
  onResetAll: () => void;
}

function SurfacePane(p: SurfacePaneProps) {
  return (
    <motion.div
      key="surface-pane"
      className={styles.pane}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ opacity: { duration: 0.28, ease: [0.22, 1, 0.36, 1] } }}
    >
      <SettingRow label="Text size" value={`${p.textSize}px`} tour="theme-widget-size">
        <input
          type="range"
          min={MIN_TEXT_SIZE}
          max={MAX_TEXT_SIZE}
          step={1}
          value={p.textSize}
          onChange={(e) => p.onTextSize(Number(e.target.value))}
          className={styles.slider}
          aria-label="Passage text size"
        />
      </SettingRow>

      <SettingRow label="Align" tour="theme-widget-align">
        <Segment
          options={ALIGN_OPTIONS}
          value={p.align}
          onChange={p.onAlign}
          titleFor={(a) => `Align ${a}`}
          renderLabel={(a) => <AlignIcon kind={a} />}
        />
      </SettingRow>

      <SettingRow label="Density" tour="theme-widget-density">
        <Segment options={DENSITY_OPTIONS} value={p.density} onChange={p.onDensity} />
      </SettingRow>

      <SettingRow label="Lines" value={p.maxLines} tour="theme-widget-lines">
        <Segment options={MAX_LINES_OPTIONS} value={p.maxLines} onChange={p.onMaxLines} />
      </SettingRow>

      <SettingRow label="Caret" tour="theme-widget-caret">
        <Segment options={CARET_OPTIONS} value={p.caretStyle} onChange={p.onCaretStyle} />
      </SettingRow>

      <SettingRow label="Words" value={p.wordDifficulty} tour="theme-widget-words">
        <Segment
          options={WORD_DIFFICULTIES}
          value={p.wordDifficulty}
          onChange={p.onWordDifficulty}
          renderLabel={(d) => (d === 'expert' ? 'xprt' : d)}
        />
      </SettingRow>

      <SettingRow
        label="Font"
        value={FONTS.find((f) => f.id === p.fontId)?.name}
        tour="theme-widget-font"
      >
        <div className={styles.fontGrid}>
          {FONTS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => p.onFontId(f.id)}
              className={`${styles.fontBtn} ${p.fontId === f.id ? styles.fontBtnActive : ''}`}
              style={{ fontFamily: f.stack }}
              aria-pressed={p.fontId === f.id}
              title={f.name}
            >
              Aa
            </button>
          ))}
        </div>
      </SettingRow>

      <button
        type="button"
        className={styles.resetAll}
        data-tour="theme-widget-reset"
        onClick={p.onResetAll}
      >
        Reset to defaults
      </button>
    </motion.div>
  );
}
