/**
 * Storage + lookup for the first-time tutorial.
 *
 * Two scopes, two key shapes:
 *
 *   - 'authed:<userId>' - once a logged-in user finishes or skips, the
 *     tutorial never auto-opens again for that account. They can always
 *     reopen it via the "Get tutorial" link.
 *
 *   - 'guest' - non-logged-in visitors hitting /test get the tutorial
 *     once, then it stays dismissed for 3 days. After that it re-arms
 *     so a return visitor with a fresh browser session gets a refresher.
 */

const GUEST_KEY = 'tr_tutorial_seen_guest';
const AUTHED_KEY_PREFIX = 'tr_tutorial_seen:';
const RESUME_KEY = 'tr_tutorial_resume';

const GUEST_TTL_MS = 3 * 24 * 60 * 60 * 1000; // 3 days
const RESUME_TTL_MS = 60 * 1000; // enough for one guided route hop

export type TutorialScope =
  | { kind: 'authed'; userId: string }
  | { kind: 'guest' };

interface GuestRecord {
  seenAt: number;
}

interface ResumeRecord {
  path: string;
  index: number;
  createdAt: number;
}

function keyFor(scope: TutorialScope) {
  return scope.kind === 'authed' ? `${AUTHED_KEY_PREFIX}${scope.userId}` : GUEST_KEY;
}

/** True when the tutorial should auto-open for this scope. */
export function shouldAutoOpenTutorial(scope: TutorialScope): boolean {
  if (typeof window === 'undefined') return false;
  const raw = window.localStorage.getItem(keyFor(scope));
  if (!raw) return true;

  if (scope.kind === 'authed') {
    // Logged-in users see it once per account, never re-armed.
    return false;
  }

  // Guests: re-arm after 3 days.
  try {
    const parsed = JSON.parse(raw) as GuestRecord;
    if (!parsed || typeof parsed.seenAt !== 'number') return true;
    return Date.now() - parsed.seenAt > GUEST_TTL_MS;
  } catch {
    return true;
  }
}

/** Mark the tutorial seen for this scope. */
export function markTutorialSeen(scope: TutorialScope) {
  if (typeof window === 'undefined') return;
  if (scope.kind === 'authed') {
    window.localStorage.setItem(keyFor(scope), '1');
    return;
  }
  const record: GuestRecord = { seenAt: Date.now() };
  window.localStorage.setItem(keyFor(scope), JSON.stringify(record));
}

export function queueTutorialResume(path: string, index: number) {
  if (typeof window === 'undefined') return;
  const record: ResumeRecord = { path, index, createdAt: Date.now() };
  window.sessionStorage.setItem(RESUME_KEY, JSON.stringify(record));
}

export function consumeTutorialResume(path = typeof window !== 'undefined' ? window.location.pathname : '') {
  if (typeof window === 'undefined') return null;
  const raw = window.sessionStorage.getItem(RESUME_KEY);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as ResumeRecord;
    const expired = Date.now() - parsed.createdAt > RESUME_TTL_MS;
    if (expired || parsed.path !== path || !Number.isInteger(parsed.index)) {
      if (expired || parsed.path === path) window.sessionStorage.removeItem(RESUME_KEY);
      return null;
    }
    window.sessionStorage.removeItem(RESUME_KEY);
    return parsed.index;
  } catch {
    window.sessionStorage.removeItem(RESUME_KEY);
    return null;
  }
}
