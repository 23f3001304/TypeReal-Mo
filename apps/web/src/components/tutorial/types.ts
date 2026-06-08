import type { ReactNode } from 'react';

export type IntroStep = {
  kind: 'intro';
  eyebrow: string;
  title: string;
  body: ReactNode;
};

export type PrepareContext = {
  pathname: string;
  navigateWithinTutorial: (to: string, resumeIndex: number) => void;
};

export type SpotlightStep = {
  kind: 'spotlight';
  eyebrow: string;
  title: string;
  body: ReactNode;
  /** `data-tour="<value>"` attribute on the real UI element to highlight. */
  target: string;
  /** Drive the UI into the state this step needs. */
  prepare?: (context: PrepareContext) => Promise<void> | void;
  /** Optional placement hint. Default tries below, falls back above. */
  placement?: 'top' | 'bottom' | 'left' | 'right' | 'auto';
  /** Small per-step adjustment after placement math, in viewport pixels. */
  tooltipOffsetY?: number;
};

export type Step = IntroStep | SpotlightStep;
export type TutorialVariant = 'authed' | 'guest' | 'test';
