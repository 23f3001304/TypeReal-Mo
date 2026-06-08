import type { Step } from './types';
import {
  ensureSurfaceTab,
  ensureSurfaceTabOnTest,
  ensureThemeTab,
  ensureWidgetClosed,
  ensureWidgetOpen,
} from './widgetTour';

export const AUTHED_STEPS: Step[] = [
  {
    kind: 'intro',
    eyebrow: 'welcome',
    title: 'TypeReal in 60 seconds.',
    body: (
      <p>
        A typing instrument for people already past 10 wpm. Five test modes,
        a real-time duel, a ghost that races your own best run, and a theme
        system that goes down to the inset shadow on the buttons.
      </p>
    ),
  },
  {
    kind: 'spotlight',
    eyebrow: 'navigation',
    title: 'Six places, one nav.',
    body: (
      <p>
        <strong>Dashboard</strong> (you're here), <strong>Test</strong> for
        solo runs, <strong>Duel</strong> for 1v1, <strong>Ghost</strong> to
        race your own best, <strong>History</strong> for every saved run, and
        <strong> Themes</strong> for the palette library.
      </p>
    ),
    target: 'app-nav',
    prepare: ensureWidgetClosed,
  },
  {
    kind: 'spotlight',
    eyebrow: 'jump in',
    title: 'Three ways to start.',
    body: (
      <p>
        Solo test, friend duel, or race your ghost - pick from here and
        you're typing in two clicks.
      </p>
    ),
    target: 'dashboard-cta',
    prepare: ensureWidgetClosed,
  },
  {
    kind: 'spotlight',
    eyebrow: 'your numbers',
    title: 'The stats grid.',
    body: (
      <p>
        Best WPM, average, best accuracy, total tests run. All computed in
        the database so opening this page is one cheap read.
      </p>
    ),
    target: 'dashboard-stats',
    prepare: ensureWidgetClosed,
  },
  {
    kind: 'spotlight',
    eyebrow: 'history at a glance',
    title: 'Your last few runs.',
    body: (
      <p>
        The five most recent results sit here. Full history (with filters
        per mode and per-test charts) is one click away under{' '}
        <strong>History</strong>.
      </p>
    ),
    target: 'dashboard-recent',
    prepare: ensureWidgetClosed,
  },
  {
    kind: 'spotlight',
    eyebrow: 'theme & surface',
    title: 'This is the whole instrument.',
    body: (
      <p>
        The floating control bottom-right runs every visual lever. We just
        opened it for you. It has two tabs: <em>theme</em> for colour,
        <em> surface</em> for everything that affects how the text reads.
      </p>
    ),
    target: 'theme-widget-panel',
    prepare: ensureWidgetOpen,
    placement: 'left',
  },
  {
    kind: 'spotlight',
    eyebrow: 'themes',
    title: 'Six house themes, plus your own.',
    body: (
      <p>
        Click any tile to switch instantly. Custom palettes you build in
        the editor show up under <em>yours</em>. Want one now? The{' '}
        <strong>Themes</strong> link in the nav takes you there.
      </p>
    ),
    target: 'theme-widget-themes',
    prepare: ensureThemeTab,
    placement: 'left',
  },
  {
    kind: 'spotlight',
    eyebrow: 'surface',
    title: 'Surface controls are easiest to see on Test.',
    body: (
      <p>
        The surface tab mainly changes the typing passage itself. We'll
        jump to the Test page now and continue there with every surface
        setting.
      </p>
    ),
    target: 'theme-widget-size',
    prepare: ensureSurfaceTabOnTest,
    placement: 'left',
  },
  {
    kind: 'intro',
    eyebrow: 'one more thing',
    title: 'Replay this anytime.',
    body: (
      <p>
        The <strong>Get tutorial</strong> link near the bottom of the hero
        brings this walkthrough back. Otherwise you won't see it again -
        the surface gets out of the way.
      </p>
    ),
  },
];

export const TEST_STEPS: Step[] = [
  {
    kind: 'intro',
    eyebrow: 'welcome',
    title: 'Start on the typing surface.',
    body: (
      <p>
        A typing instrument with five modes and a deep theme system. You
        can run tests right now, and the surface controls are live here so
        every change has a real passage to show.
      </p>
    ),
  },
  {
    kind: 'spotlight',
    eyebrow: 'pick a mode',
    title: 'Seven modes across the top.',
    body: (
      <p>
        <em>time</em>, <em>words</em>, <em>quote</em>, <em>zen</em>,{' '}
        <em>numbers</em>, <em>code</em>, <em>custom</em>. Pick one, the
        sub-options change to match.
      </p>
    ),
    target: 'test-modes',
    prepare: ensureWidgetClosed,
  },
  {
    kind: 'spotlight',
    eyebrow: 'tune it',
    title: 'Sub-options for the mode.',
    body: (
      <p>
        Duration / word count / difficulty / language - whichever applies
        to the mode you picked. Press <kbd>Tab</kbd> any time to restart
        the current run.
      </p>
    ),
    target: 'test-suboptions',
    prepare: ensureWidgetClosed,
  },
  {
    kind: 'spotlight',
    eyebrow: 'live stats',
    title: 'WPM, accuracy, time - updated as you type.',
    body: (
      <p>
        Numbers refresh on every keystroke and on a 200 ms wall-clock tick
        so the time keeps moving even when your fingers don't.
      </p>
    ),
    target: 'test-stats',
    prepare: ensureWidgetClosed,
  },
  {
    kind: 'spotlight',
    eyebrow: 'the passage',
    title: 'This is what surface settings change.',
    body: (
      <p>
        Text size, alignment, line count, density, font, caret feel, and
        word difficulty all show up here while you type.
      </p>
    ),
    target: 'typing-surface',
    prepare: ensureWidgetClosed,
  },
  {
    kind: 'spotlight',
    eyebrow: 'theme & surface',
    title: 'This is the whole instrument.',
    body: (
      <p>
        The floating control bottom-right runs every visual lever. We
        opened it for you. Two tabs: <em>theme</em> for colour,
        <em> surface</em> for everything that affects how the text reads.
      </p>
    ),
    target: 'theme-widget-panel',
    prepare: ensureWidgetOpen,
    placement: 'left',
  },
  {
    kind: 'spotlight',
    eyebrow: 'themes',
    title: 'Six house themes ready to go.',
    body: (
      <p>
        Click any tile to switch. Saved custom palettes appear in this same
        panel, and the house themes are always ready.
      </p>
    ),
    target: 'theme-widget-themes',
    prepare: ensureThemeTab,
    placement: 'left',
  },
  {
    kind: 'spotlight',
    eyebrow: 'surface',
    title: 'Text size changes the passage scale.',
    body: (
      <p>
        Drag this slider and watch the test passage resize. It changes the
        CSS variable used by the typing surface, not just this little panel.
      </p>
    ),
    target: 'theme-widget-size',
    prepare: ensureSurfaceTab,
    placement: 'left',
  },
  {
    kind: 'spotlight',
    eyebrow: 'surface',
    title: 'Align controls the passage rhythm.',
    body: (
      <p>
        Left, center, right, and justified alignment apply to the live
        passage on the Test page, including the last line when justified.
      </p>
    ),
    target: 'theme-widget-align',
    prepare: ensureSurfaceTab,
    placement: 'left',
  },
  {
    kind: 'spotlight',
    eyebrow: 'surface',
    title: 'Density changes line spacing.',
    body: (
      <p>
        Compact, default, and spacious tune how much breathing room the
        passage gets. This is useful when a font feels too tight or too airy.
      </p>
    ),
    target: 'theme-widget-density',
    prepare: ensureSurfaceTab,
    placement: 'left',
  },
  {
    kind: 'spotlight',
    eyebrow: 'surface',
    title: 'Lines decides how much passage stays visible.',
    body: (
      <p>
        Pick two through five lines, or full, to control when the passage
        scrolls while the caret moves through the test.
      </p>
    ),
    target: 'theme-widget-lines',
    prepare: ensureSurfaceTab,
    placement: 'left',
  },
  {
    kind: 'spotlight',
    eyebrow: 'surface',
    title: 'Caret switches the cursor feel.',
    body: (
      <p>
        Smooth gives the caret motion, instant snaps it to each character.
        The setting only matters once typing starts, so the tutorial keeps
        the keyboard quiet while it is open.
      </p>
    ),
    target: 'theme-widget-caret',
    prepare: ensureSurfaceTab,
    placement: 'left',
  },
  {
    kind: 'spotlight',
    eyebrow: 'surface',
    title: 'Words changes generated word difficulty.',
    body: (
      <p>
        Easy through mixed changes the word bank used by word-based tests.
        The current passage refreshes the next time the test restarts.
      </p>
    ),
    target: 'theme-widget-words',
    prepare: ensureSurfaceTab,
    placement: 'left',
  },
  {
    kind: 'spotlight',
    eyebrow: 'surface',
    title: 'Font changes the typing face.',
    body: (
      <p>
        These six font choices apply directly to the passage. Pick the one
        your eyes can scan fastest.
      </p>
    ),
    target: 'theme-widget-font',
    prepare: ensureSurfaceTab,
    placement: 'left',
  },
  {
    kind: 'spotlight',
    eyebrow: 'surface',
    title: 'Reset returns the surface to defaults.',
    body: (
      <p>
        This puts text size, density, caret, alignment, font, lines, and
        word difficulty back to the house defaults in one click.
      </p>
    ),
    target: 'theme-widget-reset',
    prepare: ensureSurfaceTab,
    placement: 'left',
    tooltipOffsetY: -56,
  },
  {
    kind: 'intro',
    eyebrow: 'one more thing',
    title: 'Replay this anytime.',
    body: (
      <p>
        The <strong>Get tutorial</strong> link in the top-right brings
        this walkthrough back. Finish or skip it, then the keyboard and
        navigation are yours again.
      </p>
    ),
  },
];
