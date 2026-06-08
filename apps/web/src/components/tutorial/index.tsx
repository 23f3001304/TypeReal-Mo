import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useLocation, useNavigate } from 'react-router-dom';
import { queueTutorialResume } from '../../lib/tutorial';
import {
  DASHBOARD_SURFACE_RETURN_INDEX,
  TEST_SURFACE_START_INDEX,
} from './constants';
import {
  IntroOverlay,
  NavigationWarning,
  SpotlightOverlay,
} from './overlays';
import { AUTHED_STEPS, TEST_STEPS } from './steps';
import type { PrepareContext, TutorialVariant } from './types';
import { ensureWidgetClosed } from './widgetTour';

interface Props {
  open: boolean;
  variant: TutorialVariant;
  initialIndex?: number;
  /** Called when the user finishes the last step or clicks "Skip". */
  onClose: () => void;
}

let tutorialRouteUnlockUntil = 0;

function allowTutorialRouteChange() {
  tutorialRouteUnlockUntil = Date.now() + 1200;
}

export function Tutorial({ open, variant, initialIndex = 0, onClose }: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const steps = variant === 'authed' ? AUTHED_STEPS : TEST_STEPS;
  const [index, setIndex] = useState(0);
  const [navWarning, setNavWarning] = useState(false);
  const navWarningTimerRef = useRef<number | null>(null);
  const cameFromDashboardSurfaceHopRef = useRef(false);
  const safeIndex = Math.min(index, steps.length - 1);
  const step = steps[safeIndex]!;
  const isLast = safeIndex === steps.length - 1;

  const goNext = useCallback(() => {
    setIndex((i) => Math.min(i + 1, steps.length - 1));
  }, [steps.length]);

  const navigateWithinTutorial = useCallback((to: string, resumeIndex: number) => {
    queueTutorialResume(to, resumeIndex);
    allowTutorialRouteChange();
    navigate(to);
  }, [navigate]);

  const goBack = useCallback(() => {
    if (
      variant === 'test' &&
      safeIndex === TEST_SURFACE_START_INDEX &&
      cameFromDashboardSurfaceHopRef.current
    ) {
      navigateWithinTutorial('/dashboard', DASHBOARD_SURFACE_RETURN_INDEX);
      return;
    }
    setIndex((i) => Math.max(0, i - 1));
  }, [navigateWithinTutorial, safeIndex, variant]);

  const prepareContext = useMemo<PrepareContext>(() => ({
    pathname: location.pathname,
    navigateWithinTutorial,
  }), [location.pathname, navigateWithinTutorial]);

  useEffect(() => {
    if (!open) {
      cameFromDashboardSurfaceHopRef.current = false;
      return;
    }
    cameFromDashboardSurfaceHopRef.current =
      variant === 'test' && initialIndex === TEST_SURFACE_START_INDEX;
    setIndex(Math.max(0, Math.min(initialIndex, steps.length - 1)));
  }, [initialIndex, open, steps.length, variant]);

  useEffect(() => {
    if (!open) return;
    document.documentElement.dataset.tutorialOpen = 'true';
    return () => {
      delete document.documentElement.dataset.tutorialOpen;
    };
  }, [open]);

  useNavigationLock(open, setNavWarning, navWarningTimerRef);

  const handleClose = useCallback(() => {
    void ensureWidgetClosed();
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, handleClose, goNext, goBack]);

  return (
    <AnimatePresence>
      {open && (
        <>
          {step.kind === 'intro'
            ? (
              <IntroOverlay
                key={`intro-${safeIndex}`}
                step={step}
                index={safeIndex}
                total={steps.length}
                isLast={isLast}
                onSkip={handleClose}
                onBack={safeIndex > 0 ? goBack : undefined}
                onNext={isLast ? handleClose : goNext}
              />
            )
            : (
              <SpotlightOverlay
                key={`spot-${safeIndex}`}
                step={step}
                prepareContext={prepareContext}
                index={safeIndex}
                total={steps.length}
                isLast={isLast}
                onSkip={handleClose}
                onBack={safeIndex > 0 ? goBack : undefined}
                onNext={isLast ? handleClose : goNext}
              />
            )}
          {navWarning && <NavigationWarning />}
        </>
      )}
    </AnimatePresence>
  );
}

function useNavigationLock(
  open: boolean,
  setNavWarning: (value: boolean) => void,
  navWarningTimerRef: MutableRefObject<number | null>,
) {
  useEffect(() => {
    const clearWarningTimer = () => {
      if (navWarningTimerRef.current === null) return;
      window.clearTimeout(navWarningTimerRef.current);
      navWarningTimerRef.current = null;
    };

    if (!open) {
      clearWarningTimer();
      setNavWarning(false);
      return;
    }

    const lockedUrl = new URL(window.location.href);
    const originalPushState = window.history.pushState;
    const originalReplaceState = window.history.replaceState;

    const showWarning = () => {
      clearWarningTimer();
      setNavWarning(true);
      navWarningTimerRef.current = window.setTimeout(() => {
        setNavWarning(false);
        navWarningTimerRef.current = null;
      }, 2600);
    };

    const pointsAwayFromLockedPage = (url?: string | URL | null) => {
      if (url === undefined || url === null) return false;
      try {
        const next = new URL(String(url), lockedUrl);
        return next.origin !== lockedUrl.origin
          || next.pathname !== lockedUrl.pathname
          || next.search !== lockedUrl.search;
      } catch {
        return true;
      }
    };

    const blockIfRouteChange = (url?: string | URL | null) => {
      if (!pointsAwayFromLockedPage(url)) return false;
      if (Date.now() < tutorialRouteUnlockUntil) return false;
      showWarning();
      return true;
    };

    const onClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const link = target?.closest<HTMLAnchorElement>('a[href]');
      if (!link) return;

      const href = link.getAttribute('href') ?? '';
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) {
        return;
      }

      if (!pointsAwayFromLockedPage(link.href)) return;
      if (Date.now() < tutorialRouteUnlockUntil) return;

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      showWarning();
    };

    const guardedPushState = function (
      data: unknown,
      unused: string,
      url?: string | URL | null,
    ) {
      if (blockIfRouteChange(url)) return;
      return originalPushState.call(window.history, data, unused, url);
    } as History['pushState'];

    const guardedReplaceState = function (
      data: unknown,
      unused: string,
      url?: string | URL | null,
    ) {
      if (blockIfRouteChange(url)) return;
      return originalReplaceState.call(window.history, data, unused, url);
    } as History['replaceState'];

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
      showWarning();
    };

    const onPopState = (event: PopStateEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      originalPushState.call(window.history, window.history.state, '', lockedUrl);
      showWarning();
    };

    window.history.pushState = guardedPushState;
    window.history.replaceState = guardedReplaceState;
    document.addEventListener('click', onClick, true);
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('popstate', onPopState, true);
    return () => {
      window.history.pushState = originalPushState;
      window.history.replaceState = originalReplaceState;
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('popstate', onPopState, true);
      clearWarningTimer();
    };
  }, [navWarningTimerRef, open, setNavWarning]);
}
