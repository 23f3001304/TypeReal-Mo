import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  api,
  type BrowserPushSubscription,
  type NotificationRecord,
  type PublicUser,
} from '../lib/api';
import { getUserSocket, disconnectUserSocket } from '../lib/user-socket';
import { useUser, __devSetUser } from '../hooks/useUser';

/**
 * Notification context. One per signed-in session. Owns:
 *   - the running list of notifications (fetched once + updated by socket)
 *   - the unread count
 *   - the toast queue (the last few unread, surfaced as transient banners)
 *   - the browser Notifications API permission flow
 */

interface NotificationContextValue {
  notifications: NotificationRecord[];
  unread: number;
  loading: boolean;
  refresh: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  removeNotification: (id: string) => Promise<void>;
  toasts: ToastItem[];
  dismissToast: (id: string) => void;
  /** Ask the browser for OS notification permission. Returns final state. */
  requestOsPermission: () => Promise<NotificationPermission>;
  osPermission: NotificationPermission | 'unsupported';
}

export interface ToastItem {
  id: string;
  kind: NotificationRecord['kind'];
  payload: Record<string, unknown>;
  createdAt: string;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

const MAX_TOASTS = 3;
const VAPID_KEY_STORAGE = 'typereal:push-vapid-public-key';

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user } = useUser();

  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [osPermission, setOsPermission] = useState<NotificationPermission | 'unsupported'>(
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported',
  );

  const seenIds = useRef<Set<string>>(new Set());
  const pushEnabledRef = useRef(false);

  const subscribeToWebPush = useCallback(async () => {
    if (!user) return false;
    if (!isPushSupported()) return false;
    if (Notification.permission !== 'granted') return false;

    try {
      const { publicKey } = await api.pushPublicKey();
      if (!publicKey) return false;

      const registration = await getPushServiceWorkerRegistration();
      let subscription = await registration.pushManager.getSubscription();

      if (subscription && didVapidKeyChange(publicKey)) {
        await subscription.unsubscribe().catch(() => false);
        subscription = null;
      }

      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }

      const serialised = serialisePushSubscription(subscription);
      if (!serialised) return false;

      await api.savePushSubscription(serialised);
      rememberVapidKey(publicKey);
      pushEnabledRef.current = true;
      return true;
    } catch {
      pushEnabledRef.current = false;
      return false;
    }
  }, [user]);

  // ---- initial fetch + reset on sign-out ------------------------------
  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await api.notifications();
      setNotifications(res.notifications);
      setUnread(res.unread);
      for (const n of res.notifications) seenIds.current.add(n.id);
      const resolvedIds = new Set(res.notifications.filter((n) => n.readAt).map((n) => n.id));
      if (resolvedIds.size > 0) {
        setToasts((prev) => prev.filter((toast) => !resolvedIds.has(toast.id)));
      }
    } catch {
      // best-effort; bell will just show no badge
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setUnread(0);
      seenIds.current.clear();
      disconnectUserSocket();
      return;
    }
    refresh();
  }, [user, refresh]);

  useEffect(() => {
    if (!user) {
      pushEnabledRef.current = false;
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    void subscribeToWebPush();
  }, [user, subscribeToWebPush]);

  // ---- socket subscription --------------------------------------------
  useEffect(() => {
    if (!user) return;
    const socket = getUserSocket();

    const handleNew = (record: NotificationRecord) => {
      // Dedupe; sockets can fire while a fetch is mid-flight.
      if (seenIds.current.has(record.id)) return;
      seenIds.current.add(record.id);

      setNotifications((prev) => [record, ...prev].slice(0, 50));
      setUnread((u) => u + 1);
      pushToast(record);
      fireOsNotification(record);
    };

    socket.on('notification:new', handleNew);
    return () => {
      socket.off('notification:new', handleNew);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // ---- toast queue ----------------------------------------------------
  // Auto-dismiss (with pause-on-hover) is owned by <NotificationToasts>, so
  // the timer can pause while the user is reading/interacting with the stack.
  const pushToast = useCallback((record: NotificationRecord) => {
    const toast: ToastItem = {
      id: record.id,
      kind: record.kind,
      payload: record.payload,
      createdAt: record.createdAt,
    };
    setToasts((prev) => {
      const next = [toast, ...prev.filter((t) => t.id !== toast.id)];
      return next.slice(0, MAX_TOASTS);
    });
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const removePrunedNotifications = useCallback((ids: string[] | undefined) => {
    if (!ids || ids.length === 0) return;
    const removed = new Set(ids);
    setNotifications((prev) => prev.filter((n) => !removed.has(n.id)));
    setToasts((prev) => prev.filter((toast) => !removed.has(toast.id)));
  }, []);

  // ---- OS notification (only when the tab is hidden) ------------------
  const fireOsNotification = useCallback((record: NotificationRecord) => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    // If Web Push is active, the service worker owns background notifications.
    if (pushEnabledRef.current) return;
    // Only nag the user if they aren't looking at the tab.
    if (document.visibilityState === 'visible') return;

    const { title, body } = describeNotification(record);
    try {
      const n = new Notification(title, { body, tag: record.id });
      n.onclick = () => {
        window.focus();
        n.close();
      };
    } catch {
      // ignored - some browsers throw if permission was revoked mid-session
    }
  }, []);

  // ---- DEV-only preview harness (window.__trDev) ----------------------
  // Push fake notifications / fake a signed-in user from the console so the
  // toast stack + bell can be previewed without a backend. Tree-shaken in prod.
  useEffect(() => {
    if (!import.meta.env.DEV || typeof window === 'undefined') return;

    const ingest = (record: NotificationRecord) => {
      if (seenIds.current.has(record.id)) return;
      seenIds.current.add(record.id);
      setNotifications((prev) => [record, ...prev].slice(0, 50));
      setUnread((u) => u + 1);
      pushToast(record);
      fireOsNotification(record);
    };

    const KINDS: NotificationRecord['kind'][] = ['friend_request', 'duel_invite', 'friend_accepted'];
    const NAMES = ['Ari', 'Mina', 'Devon', 'Sora', 'Kai', 'Noa'];
    let seq = 0;

    const notify = (over: Partial<NotificationRecord> = {}) => {
      seq += 1;
      const id = over.id ?? `dev-${Date.now()}-${seq}`;
      const name = NAMES[seq % NAMES.length];
      const record: NotificationRecord = {
        id,
        kind: over.kind ?? KINDS[seq % KINDS.length],
        payload: over.payload ?? {
          from: { displayName: name },
          requestId: id,
          inviteId: id,
          roomCode: 'ABCD',
        },
        readAt: null,
        createdAt: new Date().toISOString(),
        ...over,
      };
      ingest(record);
      return id;
    };

    (window as unknown as Record<string, unknown>).__trDev = {
      notify,
      burst: (count = 3, gapMs = 700) => {
        for (let i = 0; i < count; i += 1) window.setTimeout(() => notify(), i * gapMs);
      },
      clear: () => { setNotifications([]); setUnread(0); setToasts([]); },
      expand: (value = true) =>
        window.dispatchEvent(new CustomEvent('tr:toasts-expand', { detail: value })),
      login: (over: Partial<PublicUser> = {}) =>
        __devSetUser({ id: 'dev-user', email: 'dev@typereal.test', displayName: 'Hemang', avatarUrl: null, ...over }),
      logout: () => __devSetUser(null),
    };
    // eslint-disable-next-line no-console
    console.info('[TypeReal dev] __trDev ready — try __trDev.login() then __trDev.burst(3)');

    return () => { delete (window as unknown as Record<string, unknown>).__trDev; };
  }, [pushToast, fireOsNotification]);

  const requestOsPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'denied' as NotificationPermission;
    }
    if (Notification.permission !== 'default') {
      setOsPermission(Notification.permission);
      if (Notification.permission === 'granted') {
        void subscribeToWebPush();
      }
      return Notification.permission;
    }
    const result = await Notification.requestPermission();
    setOsPermission(result);
    if (result === 'granted') {
      void subscribeToWebPush();
    }
    return result;
  }, [subscribeToWebPush]);

  // ---- mark read ------------------------------------------------------
  const markRead = useCallback(async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id && !n.readAt ? { ...n, readAt: new Date().toISOString() } : n)),
    );
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
    setUnread((u) => Math.max(0, u - 1));
    try {
      const res = await api.markNotificationRead(id);
      removePrunedNotifications(res.removed);
    } catch {
      // best-effort; UI is the source of truth visually
    }
  }, [removePrunedNotifications]);

  const markAllRead = useCallback(async () => {
    const now = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => (n.readAt ? n : { ...n, readAt: now })));
    setUnread(0);
    try {
      const res = await api.markAllNotificationsRead();
      removePrunedNotifications(res.removed);
    } catch {
      /* best-effort */
    }
  }, [removePrunedNotifications]);

  const removeNotification = useCallback(async (id: string) => {
    let wasUnread = false;
    setNotifications((prev) => {
      const target = prev.find((n) => n.id === id);
      wasUnread = Boolean(target && !target.readAt);
      return prev.filter((n) => n.id !== id);
    });
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
    if (wasUnread) setUnread((u) => Math.max(0, u - 1));

    try {
      await api.deleteNotification(id);
    } catch {
      await refresh();
    }
  }, [refresh]);

  const value: NotificationContextValue = useMemo(
    () => ({
      notifications,
      unread,
      loading,
      refresh,
      markRead,
      markAllRead,
      removeNotification,
      toasts,
      dismissToast,
      requestOsPermission,
      osPermission,
    }),
    [
      notifications,
      unread,
      loading,
      refresh,
      markRead,
      markAllRead,
      removeNotification,
      toasts,
      dismissToast,
      requestOsPermission,
      osPermission,
    ],
  );

  return (
    <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used inside <NotificationProvider>');
  }
  return ctx;
}

function isPushSupported() {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

async function getPushServiceWorkerRegistration() {
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  return navigator.serviceWorker.register('/sw.js');
}

function didVapidKeyChange(publicKey: string) {
  try {
    const previous = window.localStorage.getItem(VAPID_KEY_STORAGE);
    return Boolean(previous && previous !== publicKey);
  } catch {
    return false;
  }
}

function rememberVapidKey(publicKey: string) {
  try {
    window.localStorage.setItem(VAPID_KEY_STORAGE, publicKey);
  } catch {
    // Storage is advisory; push still works for the current subscription.
  }
}

function serialisePushSubscription(
  subscription: PushSubscription,
): BrowserPushSubscription | null {
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) return null;
  return {
    endpoint: json.endpoint,
    expirationTime: json.expirationTime ?? null,
    keys: {
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
    },
  };
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = `${base64String}${padding}`
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }

  return outputArray;
}

// ---- presentation helpers -------------------------------------------------

export function describeNotification(record: { kind: NotificationRecord['kind']; payload: Record<string, unknown> }) {
  const p = record.payload as Record<string, any>;
  const fromName = p?.from?.displayName ?? p?.byUser?.displayName ?? 'Someone';
  switch (record.kind) {
    case 'friend_request':
      return {
        title: 'New friend request',
        body: `${fromName} wants to be your friend on TypeReal.`,
      };
    case 'friend_accepted':
      return {
        title: 'Friend request accepted',
        body: `${fromName} is now your friend.`,
      };
    case 'friend_denied':
      return {
        title: 'Friend request declined',
        body: `${fromName} declined your request.`,
      };
    case 'duel_invite':
      return {
        title: 'Duel invite',
        body: `${fromName} wants to race you. Two minutes to answer.`,
      };
    case 'duel_invite_accepted':
      return {
        title: 'Duel accepted',
        body: `${fromName} is in. Heading to the room.`,
      };
    case 'duel_invite_denied':
      return {
        title: 'Duel declined',
        body: `${fromName} passed on the duel.`,
      };
    case 'duel_invite_expired':
      return {
        title: 'Duel invite expired',
        body: `${fromName} did not answer in time.`,
      };
    default:
      return { title: 'TypeReal', body: '' };
  }
}
