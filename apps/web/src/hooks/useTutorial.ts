import { useCallback, useEffect, useState } from 'react';
import {
  consumeTutorialResume,
  markTutorialSeen,
  shouldAutoOpenTutorial,
  type TutorialScope,
} from '../lib/tutorial';

interface UseTutorialOptions {
  autoOpen?: boolean;
}

/**
 * Owns the open/closed state for the first-time tutorial and the seen
 * flag in localStorage.
 *
 * `scope` is `null` while the parent is still figuring out who the user is
 * (e.g. /me hasn't responded yet). The hook only auto-opens once `scope`
 * becomes non-null AND the seen-flag for that scope says we haven't shown
 * it yet (or, for guests, it's past the 3-day TTL).
 *
 * Closing the tutorial - whether finishing the last step or hitting "Skip" -
 * stamps the seen-flag so it doesn't auto-open again.
 */
export function useTutorial(scope: TutorialScope | null, options: UseTutorialOptions = {}) {
  const { autoOpen = true } = options;
  const [open, setOpen] = useState(false);
  const [initialIndex, setInitialIndex] = useState(0);

  // Auto-open on first run if the scope is fresh.
  useEffect(() => {
    if (!scope) return;
    const resumeIndex = consumeTutorialResume();
    if (resumeIndex !== null) {
      setInitialIndex(resumeIndex);
      setOpen(true);
      return;
    }
    if (autoOpen && shouldAutoOpenTutorial(scope)) {
      setInitialIndex(0);
      setOpen(true);
    }
  }, [autoOpen, scope?.kind, scope?.kind === 'authed' ? scope.userId : null]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = useCallback(() => {
    if (scope) markTutorialSeen(scope);
    setOpen(false);
  }, [scope]);

  const reopen = useCallback(() => {
    setInitialIndex(0);
    setOpen(true);
  }, []);

  return { open, close, reopen, initialIndex };
}
