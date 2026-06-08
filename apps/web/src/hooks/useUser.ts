import { useCallback, useEffect, useState } from 'react';
import { api, type PublicUser } from '../lib/api';

interface UseUserResult {
  user: PublicUser | null;
  loading: boolean;
  /** Re-fetch /me. Force after login/logout to refresh the shared cache. */
  refresh: (opts?: { force?: boolean }) => Promise<void>;
  /** Hit /api/auth/logout, clear local state. */
  signOut: () => Promise<void>;
}

const USER_CACHE_TTL_MS = 30_000;
const VAPID_KEY_STORAGE = 'typereal:push-vapid-public-key';

let cachedUser: PublicUser | null = null;
let hasCachedUser = false;
let cachedAt = 0;
let userRequest: Promise<PublicUser | null> | null = null;
let userRequestVersion = 0;

// --- DEV-only fake-user injection (tree-shaken out of production builds) ---
// Lets `window.__trDev.login()` flip the app into a signed-in state without a
// backend, so the nav/bell can be previewed locally. No effect when DEV=false.
type DevUserListener = (user: PublicUser | null) => void;
const devUserListeners = new Set<DevUserListener>();
export function __devSetUser(user: PublicUser | null) {
  cachedUser = user;
  hasCachedUser = true;
  cachedAt = Date.now();
  devUserListeners.forEach((fn) => fn(user));
}

function readFreshCachedUser() {
  if (!hasCachedUser) return { hit: false, user: null };
  if (Date.now() - cachedAt > USER_CACHE_TTL_MS) return { hit: false, user: cachedUser };
  return { hit: true, user: cachedUser };
}

async function loadCurrentUser(force = false) {
  const cached = readFreshCachedUser();
  if (!force && cached.hit) return cached.user;

  if (!force && userRequest) return userRequest;

  const version = ++userRequestVersion;
  userRequest = api.me()
    .then((res) => res.user)
    .catch(() => null)
    .then((user) => {
      if (version === userRequestVersion) {
        cachedUser = user;
        hasCachedUser = true;
        cachedAt = Date.now();
      }
      return user;
    })
    .finally(() => {
      if (version === userRequestVersion) {
        userRequest = null;
      }
    });

  return userRequest;
}

/**
 * Reads the current session from the API. Returns `user: null` when
 * anonymous (no session cookie) or while loading the first response.
 */
export function useUser(): UseUserResult {
  const cached = readFreshCachedUser();
  const [user, setUser] = useState<PublicUser | null>(cached.user);
  const [loading, setLoading] = useState(!cached.hit);

  const refresh = useCallback(async (opts?: { force?: boolean }) => {
    const force = opts?.force ?? false;
    const cached = readFreshCachedUser();
    if (!force && cached.hit) {
      setUser(cached.user);
      setLoading(false);
      return;
    }

    setLoading(true);
    const user = await loadCurrentUser(force);
    setUser(user);
    setLoading(false);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await dropBrowserPushSubscription();
      await api.logout();
    } catch {
      // Logout is idempotent; if the backend session is already gone,
      // we still want the UI to leave the signed-in state.
    } finally {
      cachedUser = null;
      hasCachedUser = true;
      cachedAt = Date.now();
      setUser(null);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // DEV: subscribe to fake-user injection from window.__trDev.login/logout.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const listener: DevUserListener = (next) => {
      setUser(next);
      setLoading(false);
    };
    devUserListeners.add(listener);
    return () => { devUserListeners.delete(listener); };
  }, []);

  return { user, loading, refresh, signOut };
}

async function dropBrowserPushSubscription() {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return;
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;

    await api.deletePushSubscription(subscription.endpoint).catch(() => undefined);
    await subscription.unsubscribe().catch(() => false);
    window.localStorage.removeItem(VAPID_KEY_STORAGE);
  } catch {
    // Signing out should not get stuck on best-effort push cleanup.
  }
}
