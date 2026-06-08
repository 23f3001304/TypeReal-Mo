import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { usePendingActions } from '../../hooks/usePendingActions';
import { api } from '../../lib/api';
import {
  describeNotification,
  useNotifications,
  type ToastItem,
} from '../../contexts/notifications';
import styles from './styles.module.css';

/** How long a toast lingers before auto-dismissing (paused while hovered). */
const TOAST_TTL_MS = 6_500;
/** Vertical gap between cards when the stack is fanned out. */
const EXPAND_GAP = 12;
/** How far each card behind the front one peeks upward when collapsed. */
const COLLAPSED_PEEK = 14;
/** Each card behind shrinks by this much when collapsed (deck depth). */
const COLLAPSED_SCALE_STEP = 0.05;
/** Cards past this index fade out entirely when collapsed. */
const MAX_VISIBLE = 3;
/** Used for the hover hit-area before a card has been measured. */
const FALLBACK_HEIGHT = 76;

const actionKey = {
  acceptFriend: (id: string) => `toast:friend:accept:${id}`,
  denyFriend: (id: string) => `toast:friend:deny:${id}`,
  acceptDuel: (id: string) => `toast:duel:accept:${id}`,
  denyDuel: (id: string) => `toast:duel:deny:${id}`,
};

export function NotificationToasts() {
  const navigate = useNavigate();
  const { toasts, dismissToast, markRead } = useNotifications();
  const { isPending, runPending } = usePendingActions();
  const reduceMotion = useReducedMotion();

  const [expanded, setExpanded] = useState(false);
  const [heights, setHeights] = useState<Record<string, number>>({});

  const reportHeight = useCallback((id: string, height: number) => {
    setHeights((prev) => (prev[id] === height ? prev : { ...prev, [id]: height }));
  }, []);

  // DEV: let window.__trDev.expand(bool) force the fanned-out state for preview
  // (synthetic hover is unreliable since no real pointer is over the stack).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const onExpand = (event: Event) =>
      setExpanded(Boolean((event as CustomEvent<boolean>).detail));
    window.addEventListener('tr:toasts-expand', onExpand);
    return () => window.removeEventListener('tr:toasts-expand', onExpand);
  }, []);

  // ---- pause-on-hover auto-dismiss timers ------------------------------
  // The context no longer auto-dismisses; we own the TTL here so the timer
  // pauses while the deck is expanded (hover/focus) and resumes on leave.
  const timersRef = useRef<
    Map<string, { remaining: number; startedAt: number; handle: number | null }>
  >(new Map());

  // Keep one timer entry per live toast.
  useEffect(() => {
    const timers = timersRef.current;
    const live = new Set(toasts.map((t) => t.id));
    for (const id of [...timers.keys()]) {
      if (!live.has(id)) {
        const entry = timers.get(id);
        if (entry?.handle) window.clearTimeout(entry.handle);
        timers.delete(id);
      }
    }
    for (const toast of toasts) {
      if (!timers.has(toast.id)) {
        timers.set(toast.id, { remaining: TOAST_TTL_MS, startedAt: 0, handle: null });
      }
    }
  }, [toasts]);

  // Run timers while collapsed; pause (banking elapsed) while expanded.
  useEffect(() => {
    const timers = timersRef.current;

    if (!expanded) {
      const now = Date.now();
      for (const [id, entry] of timers.entries()) {
        if (entry.handle) continue;
        entry.startedAt = now;
        entry.handle = window.setTimeout(() => dismissToast(id), entry.remaining);
      }
    }

    return () => {
      const now = Date.now();
      for (const entry of timers.values()) {
        if (entry.handle) {
          window.clearTimeout(entry.handle);
          entry.handle = null;
          entry.remaining = Math.max(0, entry.remaining - (now - entry.startedAt));
        }
      }
    };
  }, [expanded, toasts, dismissToast]);

  // ---- action handlers -------------------------------------------------
  const handleAcceptFriend = useCallback(
    async (toast: ToastItem) => {
      const id = (toast.payload as any)?.requestId;
      if (!id) return;
      await runPending(actionKey.acceptFriend(toast.id), async () => {
        try {
          await api.acceptFriendRequest(String(id));
          void markRead(toast.id);
          dismissToast(toast.id);
        } catch {
          /* ignore */
        }
      });
    },
    [markRead, dismissToast, runPending],
  );

  const handleDenyFriend = useCallback(
    async (toast: ToastItem) => {
      const id = (toast.payload as any)?.requestId;
      if (!id) return;
      await runPending(actionKey.denyFriend(toast.id), async () => {
        try {
          await api.denyFriendRequest(String(id));
          void markRead(toast.id);
          dismissToast(toast.id);
        } catch {
          /* ignore */
        }
      });
    },
    [markRead, dismissToast, runPending],
  );

  const handleAcceptDuel = useCallback(
    async (toast: ToastItem) => {
      const id = (toast.payload as any)?.inviteId;
      if (!id) return;
      await runPending(actionKey.acceptDuel(toast.id), async () => {
        try {
          const res = await api.acceptDuelInvite(String(id));
          const roomCode = res.invite.match?.roomCode;
          if (roomCode) navigate(`/duel/${encodeURIComponent(roomCode)}`);
          void markRead(toast.id);
          dismissToast(toast.id);
        } catch {
          /* ignore */
        }
      });
    },
    [markRead, dismissToast, navigate, runPending],
  );

  const handleDenyDuel = useCallback(
    async (toast: ToastItem) => {
      const id = (toast.payload as any)?.inviteId;
      if (!id) return;
      await runPending(actionKey.denyDuel(toast.id), async () => {
        try {
          await api.denyDuelInvite(String(id));
          void markRead(toast.id);
          dismissToast(toast.id);
        } catch {
          /* ignore */
        }
      });
    },
    [markRead, dismissToast, runPending],
  );

  // ---- stack geometry --------------------------------------------------
  const heightOf = (id: string) => heights[id] ?? FALLBACK_HEIGHT;

  // Cumulative top-offset of each card when the deck is fanned out.
  const expandedOffsets: number[] = [];
  {
    let acc = 0;
    toasts.forEach((toast, i) => {
      expandedOffsets[i] = acc;
      acc += heightOf(toast.id) + EXPAND_GAP;
    });
  }

  const frontHeight = toasts[0] ? heightOf(toasts[0].id) : 0;
  const visibleCount = Math.min(toasts.length, MAX_VISIBLE);
  const collapsedHeight = frontHeight + Math.max(0, visibleCount - 1) * COLLAPSED_PEEK;
  const expandedHeight = toasts.reduce(
    (sum, toast, i) => sum + heightOf(toast.id) + (i > 0 ? EXPAND_GAP : 0),
    0,
  );
  const containerHeight = toasts.length === 0 ? 0 : expanded ? expandedHeight : collapsedHeight;

  const expand = useCallback(() => setExpanded(true), []);
  const collapse = useCallback(() => setExpanded(false), []);

  return (
    <div
      className={`${styles.stack} ${expanded ? styles.stackExpanded : ''}`}
      style={{ height: containerHeight }}
      aria-live="polite"
      aria-label="Notifications"
      onMouseEnter={expand}
      onMouseLeave={collapse}
      onFocusCapture={expand}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) collapse();
      }}
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast, i) => {
          const { title, body } = describeNotification(toast);
          const isFriendRequest = toast.kind === 'friend_request';
          const isDuelInvite = toast.kind === 'duel_invite';
          const acceptingFriend = isPending(actionKey.acceptFriend(toast.id));
          const denyingFriend = isPending(actionKey.denyFriend(toast.id));
          const acceptingDuel = isPending(actionKey.acceptDuel(toast.id));
          const denyingDuel = isPending(actionKey.denyDuel(toast.id));

          const offset = expanded ? expandedOffsets[i] : i * COLLAPSED_PEEK;
          const scale = expanded ? 1 : Math.max(0.85, 1 - i * COLLAPSED_SCALE_STEP);
          const opacity = expanded ? 1 : i < MAX_VISIBLE ? 1 : 0;

          return (
            <ToastCard
              key={toast.id}
              id={toast.id}
              offset={offset}
              scale={scale}
              opacity={opacity}
              zIndex={toasts.length - i}
              interactive={expanded || i === 0}
              reduceMotion={Boolean(reduceMotion)}
              onMeasure={reportHeight}
              onHoverStart={expand}
            >
              <span className={styles.dot} aria-hidden />
              <div className={styles.body}>
                <span className={styles.title}>{title}</span>
                <span className={styles.message}>{body}</span>
              </div>
              <div className={styles.actions}>
                {isFriendRequest && (
                  <>
                    <button
                      type="button"
                      className={styles.actionPrimary}
                      onClick={() => handleAcceptFriend(toast)}
                      disabled={acceptingFriend || denyingFriend}
                      data-loading={acceptingFriend ? 'true' : undefined}
                      aria-busy={acceptingFriend || undefined}
                    >
                      {acceptingFriend ? 'Accepting' : 'Accept'}
                    </button>
                    <button
                      type="button"
                      className={styles.actionSecondary}
                      onClick={() => handleDenyFriend(toast)}
                      disabled={acceptingFriend || denyingFriend}
                      data-loading={denyingFriend ? 'true' : undefined}
                      aria-busy={denyingFriend || undefined}
                    >
                      {denyingFriend ? 'Denying' : 'Deny'}
                    </button>
                  </>
                )}
                {isDuelInvite && (
                  <>
                    <button
                      type="button"
                      className={styles.actionPrimary}
                      onClick={() => handleAcceptDuel(toast)}
                      disabled={acceptingDuel || denyingDuel}
                      data-loading={acceptingDuel ? 'true' : undefined}
                      aria-busy={acceptingDuel || undefined}
                    >
                      {acceptingDuel ? 'Joining' : 'Race'}
                    </button>
                    <button
                      type="button"
                      className={styles.actionSecondary}
                      onClick={() => handleDenyDuel(toast)}
                      disabled={acceptingDuel || denyingDuel}
                      data-loading={denyingDuel ? 'true' : undefined}
                      aria-busy={denyingDuel || undefined}
                    >
                      {denyingDuel ? 'Declining' : 'Decline'}
                    </button>
                  </>
                )}
                {!isFriendRequest && !isDuelInvite && (
                  <button type="button" className={styles.close} onClick={() => dismissToast(toast.id)}>
                    Dismiss
                  </button>
                )}
              </div>
            </ToastCard>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

interface ToastCardProps {
  id: string;
  offset: number;
  scale: number;
  opacity: number;
  zIndex: number;
  interactive: boolean;
  reduceMotion: boolean;
  onMeasure: (id: string, height: number) => void;
  onHoverStart: () => void;
  children: ReactNode;
}

function ToastCard({
  id,
  offset,
  scale,
  opacity,
  zIndex,
  interactive,
  reduceMotion,
  onMeasure,
  onHoverStart,
  children,
}: ToastCardProps) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const report = () => onMeasure(id, el.offsetHeight);
    report();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(report);
    observer.observe(el);
    return () => observer.disconnect();
  }, [id, onMeasure]);

  return (
    <motion.div
      ref={ref}
      className={styles.toast}
      style={{ zIndex, pointerEvents: interactive ? 'auto' : 'none' }}
      initial={{ opacity: 0, y: 24, scale: 0.9 }}
      animate={{ opacity, y: -offset, scale }}
      exit={{ opacity: 0, scale: 0.9, transition: { duration: reduceMotion ? 0 : 0.16 } }}
      transition={
        reduceMotion
          ? { duration: 0 }
          : { type: 'spring', stiffness: 320, damping: 32, mass: 0.7 }
      }
      onMouseEnter={onHoverStart}
    >
      {children}
    </motion.div>
  );
}
