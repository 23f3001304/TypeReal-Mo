/**
 * The marketing sections for the landing page: hero, three feature demos,
 * the themes grid, the result preview, the quality bar, and the CTA banner.
 * Pulled out so Landing.tsx can stay a thin orchestrator.
 */

import { type CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/button';
import { CharacterRain } from '../../components/character-rain';
import { ChartPreview } from '../../components/chart-preview';
import { Panel } from '../../components/panel';
import { Pill } from '../../components/pill';
import { TypingDemo, type DemoStats } from '../../components/typing-demo';
import {
  BarItem,
  MoonIcon,
  SectionHeader,
  Stat,
  SunIcon,
  ThemeCard,
  formatElapsed,
} from './parts';
import styles from './Landing.module.css';

export const TEST_PASSAGE =
  'A typing instrument. Three lines, one caret, every keystroke under sixteen milliseconds. Numbers tabular, motion restrained, the rest is you.';

export const DUEL_PASSAGE =
  'You and one other person, the same passage, two cursors, no chat. Whoever finishes first, with cleaner accuracy, wins. That is the entire game.';

export const GHOST_PASSAGE =
  'Your best run becomes a second cursor on the next attempt. Catch it, pass it, set the new pace. The ghost never lies and never gloats.';

interface NavProps {
  theme: 'default' | 'paper';
  signedIn: boolean;
  onToggleTheme: () => void;
}

export function LandingNav({ theme, signedIn, onToggleTheme }: NavProps) {
  const navigate = useNavigate();
  return (
    <header className={styles.nav} data-anim="nav">
      <a href="/" className={styles.brand}>
        <span className={styles.brandMark} aria-hidden />
        <span className={styles.brandName}>TypeReal</span>
      </a>

      <nav className={styles.navLinks} aria-label="Primary">
        <a href="#test">Test</a>
        <a href="#duel">Duel</a>
        <a href="#ghost">Ghost</a>
        <a href="#themes">Themes</a>
        <a href="#results">Results</a>
      </nav>

      <div className={styles.navActions}>
        <button
          className={styles.iconButton}
          onClick={onToggleTheme}
          aria-label="Toggle theme"
          title={theme === 'default' ? 'Switch to Paper' : 'Switch to Default'}
        >
          {theme === 'default' ? <SunIcon /> : <MoonIcon />}
        </button>
        <Link to={signedIn ? '/dashboard' : '/login'} className={styles.signIn}>
          {signedIn ? 'Dashboard' : 'Sign in'}
        </Link>
        <Button variant="primary" className={styles.navCta} onClick={() => navigate('/test')}>
          Start typing
        </Button>
      </div>
    </header>
  );
}

interface HeroProps {
  signedIn: boolean;
  isMobile: boolean;
}

export function Hero({ signedIn, isMobile }: HeroProps) {
  const navigate = useNavigate();
  return (
    <section className={styles.hero}>
      <h1 className={styles.headline} data-anim="headline">Type fast. Type real.</h1>
      <p className={styles.tagline} data-anim="tagline">
        A typing instrument for the people already past 10&nbsp;wpm.
      </p>
      <p className={styles.lede} data-anim="lede">
        Seven test modes. A server-authoritative 1v1 duel with the opponent's cursor on your screen.
        A ghost mode that paces you against your fastest previous run on the exact same setup.
        A theme system editable down to every color token.
      </p>
      <div className={styles.ctaRow} data-anim="cta">
        <Button
          variant="primary"
          onClick={() => navigate('/test')}
          disabled={isMobile}
          title={isMobile ? 'Typing tests are desktop only' : undefined}
        >
          {isMobile ? 'Desktop only' : 'Start typing →'}
        </Button>
        <Button onClick={() => navigate(signedIn ? '/dashboard' : '/signup')}>
          {signedIn ? 'Dashboard' : 'Create an account'}
        </Button>
      </div>
      <ul className={styles.heroPoints} data-anim="bullets">
        <li><span aria-hidden>·</span> Keystroke to pixel in under 16&nbsp;ms</li>
        <li><span aria-hidden>·</span> No signup to start typing</li>
        <li><span aria-hidden>·</span> Desktop-first, by design</li>
      </ul>
    </section>
  );
}

interface TestSectionProps {
  stats: DemoStats;
  onStats: (next: DemoStats) => void;
}

export function TestSection({ stats, onStats }: TestSectionProps) {
  return (
    <section className={styles.section} data-anim="section" id="test">
      <SectionHeader
        eyebrow="The surface"
        title="Three lines. One caret. Everything else gets out of the way."
        subtitle="Monospace by default. The caret slides 80&nbsp;ms between cells and snaps on line wrap. Stats refresh in tabular numbers so nothing twitches under your eyes while you type. Seven modes when you want them, none when you don't."
      />

      <div className={styles.modeRow}>
        <Pill active>time</Pill><Pill>words</Pill><Pill>quote</Pill><Pill>zen</Pill>
        <Pill>numbers</Pill><Pill>code</Pill><Pill>custom</Pill>
        <span className={styles.modeDivider} />
        <Pill active>60</Pill><Pill>30</Pill><Pill>15</Pill>
      </div>

      <Panel className={styles.demoPanel}>
        <TypingDemo passage={TEST_PASSAGE} speedMs={75} onStats={onStats} />
        <div className={styles.demoStats}>
          <Stat label="wpm"  value={String(stats.wpm)} />
          <Stat label="raw"  value={String(stats.rawWpm)} />
          <Stat label="acc"  value={`${stats.accuracy.toFixed(1)}&nbsp;%`} />
          <Stat label="time" value={formatElapsed(stats.elapsedSec)} />
        </div>
      </Panel>
    </section>
  );
}

interface DuelSectionProps {
  opponentLead: number;
  onOpponentLead: (n: number) => void;
}

export function DuelSection({ opponentLead, onOpponentLead }: DuelSectionProps) {
  return (
    <section className={styles.section} data-anim="section" id="duel">
      <SectionHeader
        eyebrow="Duel"
        title="A shareable room. The same passage. Two cursors."
        subtitle="Send a 6-character code and race. The server holds the truth about both positions, so a hacked DOM moves no one. Their characters take their colour as they pass them. Yours stay white."
      />
      <Panel className={styles.demoPanel}>
        <TypingDemo
          passage={DUEL_PASSAGE}
          speedMs={70}
          withOpponent
          opponentSpeedMs={55}
          errors={[18, 52]}
          onOpponentLead={onOpponentLead}
        />
        <div className={styles.duelLegend}>
          <span><span className={`${styles.swatch} ${styles.swatchYou}`} /> you</span>
          <span>
            <span className={`${styles.swatch} ${styles.swatchOpp}`} />{' '}opponent ·{' '}
            {opponentLead > 0 ? <>ahead by <span className="tr-tnum">{opponentLead}</span></> : 'level'}
          </span>
        </div>
      </Panel>
    </section>
  );
}

interface GhostSectionProps {
  ghostLead: number;
  onGhostLead: (n: number) => void;
}

export function GhostSection({ ghostLead, onGhostLead }: GhostSectionProps) {
  return (
    <section className={styles.section} data-anim="section" id="ghost">
      <SectionHeader
        eyebrow="Ghost"
        title="A race against your own best run."
        subtitle="Pick a mode. Your fastest clean attempt for that exact setup shows up as a second cursor and types ahead of you at the pace it set last time. Catch it, pass it, and the new run becomes the next ghost."
      />
      {/* Locally remap the opponent token to the ghost token so the second
          cursor reads as the player's past self instead of a live opponent. */}
      <Panel
        className={styles.demoPanel}
        style={{ ['--tr-color-opponent' as string]: 'var(--tr-color-ghost)' } as CSSProperties}
      >
        <TypingDemo
          passage={GHOST_PASSAGE}
          speedMs={75}
          withOpponent
          opponentSpeedMs={62}
          errors={[24]}
          onOpponentLead={onGhostLead}
        />
        <div className={styles.duelLegend}>
          <span><span className={`${styles.swatch} ${styles.swatchYou}`} /> you</span>
          <span>
            <span className={styles.swatch} style={{ background: 'var(--tr-color-ghost)' }} />{' '}
            ghost ·{' '}
            {ghostLead > 0 ? <>ahead by <span className="tr-tnum">{ghostLead}</span></> : 'level'}
          </span>
        </div>
      </Panel>
    </section>
  );
}

export function ThemesSection() {
  return (
    <section className={styles.section} data-anim="section" id="themes">
      <SectionHeader
        eyebrow="Themes"
        title="Six themes built in. Fifteen tokens to bend. One link to share."
        subtitle="The editor surfaces every color the app draws with, grouped by surface stack, text, borders, and the semantic palette (correct, error, opponent, ghost). Edit them with live preview against a real typing surface. Save your own. Send anyone the link and yours becomes theirs."
      />
      <div className={styles.themesGrid}>
        <ThemeCard name="Default"    tag="dark · house"         swatches={['#0c0c0d', '#131316', '#e8e8ea', '#d97757']} />
        <ThemeCard name="Paper"      tag="light · editorial"    swatches={['#fafaf7', '#f2f2ed', '#1a1a1c', '#c25a3e']} />
        <ThemeCard name="Solar Dusk" tag="dark · warm"          swatches={['#1a1410', '#221a14', '#e8d4b8', '#ff8c42']} />
        <ThemeCard name="Carbon"     tag="dark · monochrome"    swatches={['#0a0a0a', '#161616', '#e8e8e8', '#8a8a8a']} />
        <ThemeCard name="Plasma"     tag="dark · high-contrast" swatches={['#08080c', '#15151c', '#f0f0f5', '#e83cc4']} />
        <ThemeCard name="Forest"     tag="dark · desaturated"   swatches={['#0d130e', '#161e18', '#d8e0d6', '#7aa088']} />
      </div>
    </section>
  );
}

export function ResultsSection() {
  return (
    <section className={styles.section} data-anim="section" id="results">
      <SectionHeader
        eyebrow="Results"
        title="One large number. The chart. The line of metadata."
        subtitle="No confetti, no exclamation marks, no parade. The number is the result; the page is its frame. Slip below 70&nbsp;% accuracy and the test fails out loud, in red, so a sloppy run never poses as a clean one."
      />
      <Panel className={styles.resultPanel}>
        <div className={styles.wpmBlock}>
          <div className={styles.wpmNumber}><span className="tr-tnum">147</span></div>
          <div className={styles.wpmUnit}>wpm</div>
        </div>
        <div className={styles.resultStats}>
          <Stat label="raw"         value="156" />
          <Stat label="accuracy"    value="98.2&nbsp;%" />
          <Stat label="consistency" value="84&nbsp;%" />
          <Stat label="characters"  value="441/8" />
          <Stat label="time"        value="60&nbsp;s" />
        </div>
        <ChartPreview />
        <div className={styles.resultMeta}>60&nbsp;s ENGLISH · 16&nbsp;MAY&nbsp;2026 · 14:32</div>
      </Panel>
    </section>
  );
}

export function QualityBarSection() {
  return (
    <section className={styles.section} data-anim="section">
      <SectionHeader
        eyebrow="The bar"
        title="The numbers we hold ourselves to."
        subtitle="The contract for every screen. If one of these slips, the screen is not done."
      />
      <div className={styles.barGrid}>
        <BarItem label="Keystroke → visual" value="< 16&nbsp;ms" />
        <BarItem label="Caret transition"   value="80&nbsp;ms" />
        <BarItem label="State changes"      value="120&nbsp;ms" />
        <BarItem label="Reduced motion"     value="honored" />
        <BarItem label="Tabular numbers"    value="everywhere" />
        <BarItem label="Accent uses / page" value="≤ 2" />
      </div>
    </section>
  );
}

interface CtaBannerProps {
  signedIn: boolean;
  isMobile: boolean;
}

export function CtaBanner({ signedIn, isMobile }: CtaBannerProps) {
  const navigate = useNavigate();
  return (
    <section className={styles.ctaBanner} data-anim="banner">
      <CharacterRain number={22} />
      <div className={styles.ctaBannerInner}>
        <h2 className={styles.ctaBannerTitle}>Ready when you are.</h2>
        <p className={styles.ctaBannerSub}>No signup. No setup. Open the surface and type.</p>
        <div className={styles.ctaBannerActions}>
          <button
            className={styles.ctaBannerButton}
            onClick={() => navigate('/test')}
            disabled={isMobile}
            title={isMobile ? 'Typing tests are desktop only' : undefined}
          >
            {isMobile ? 'Desktop only' : 'Start typing →'}
          </button>
          <button
            className={styles.ctaBannerButtonGhost}
            onClick={() => navigate(signedIn ? '/duel' : '/signup')}
            disabled={isMobile}
            title={isMobile ? 'Duels are desktop only' : undefined}
          >
            {isMobile ? 'Duel desktop only' : 'Challenge a friend'}
          </button>
        </div>
      </div>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerBrand}>
        <span className={styles.brandMark} aria-hidden />
        <span>TypeReal</span>
      </div>
      <div className={styles.footerLinks}>
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms and Conditions</Link>
      </div>
      <div className={styles.footerMeta}>built May 2026</div>
    </footer>
  );
}
