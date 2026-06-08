import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { usePendingActions } from '../../hooks/usePendingActions';
import { api, type NotificationRecord } from '../../lib/api';
import {
  describeNotification,
  useNotifications,
} from '../../contexts/notifications';
import styles from './styles.module.css';

const actionKey = {
  markAll: 'notifications:mark-all',
  osPermission: 'notifications:os-permission',
  acceptFriend: (id: string) => `notification:friend:accept:${id}`,
  denyFriend: (id: string) => `notification:friend:deny:${id}`,
  acceptDuel: (id: string) => `notification:duel:accept:${id}`,
  denyDuel: (id: string) => `notification:duel:deny:${id}`,
};

export function NotificationBell() {
  const navigate = useNavigate();
  const {
    notifications,
    unread,
    loading,
    markRead,
    markAllRead,
    removeNotification,
    osPermission,
    requestOsPermission,
  } = useNotifications();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const { isPending, runPending } = usePendingActions();
  const reduceMotion = useReducedMotion();

  // Replay the badge "ping" each time the unread count climbs (a new arrival),
  // not on the first paint or when the count drops from marking things read.
  const [pingKey, setPingKey] = useState(0);
  const prevUnreadRef = useRef(unread);
  useEffect(() => {
    const prev = prevUnreadRef.current;
    if (unread > prev) setPingKey((k) => k + 1);
    prevUnreadRef.current = unread;
  }, [unread]);

  const badgeLabel = unread > 99 ? '99+' : String(unread);

  // Close on outside click / escape.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const handleItemClick = useCallback(
    (record: NotificationRecord) => {
      void markRead(record.id);
      const payload = record.payload as Record<string, any>;
      if (record.kind === 'duel_invite' && payload?.roomCode) {
        // Recipient still has to accept it from the dropdown actions; tapping
        // the body just opens the friends page (which surfaces invites too).
        navigate('/friends');
        setOpen(false);
        return;
      }
      if (record.kind === 'duel_invite_accepted' && payload?.roomCode) {
        navigate(`/duel/${encodeURIComponent(String(payload.roomCode))}`);
        setOpen(false);
        return;
      }
      if (record.kind === 'friend_request' || record.kind === 'friend_accepted') {
        navigate('/friends');
        setOpen(false);
      }
    },
    [markRead, navigate],
  );

  const handleAcceptFriend = useCallback(
    async (record: NotificationRecord) => {
      const payload = record.payload as Record<string, any>;
      const id = payload?.requestId;
      if (!id) return;
      await runPending(actionKey.acceptFriend(record.id), async () => {
        try {
          await api.acceptFriendRequest(String(id));
          await markRead(record.id);
        } catch {
          /* surfaced via toast on the friends page */
        }
      });
    },
    [markRead, runPending],
  );

  const handleDenyFriend = useCallback(
    async (record: NotificationRecord) => {
      const payload = record.payload as Record<string, any>;
      const id = payload?.requestId;
      if (!id) return;
      await runPending(actionKey.denyFriend(record.id), async () => {
        try {
          await api.denyFriendRequest(String(id));
          await markRead(record.id);
        } catch {
          /* ignore */
        }
      });
    },
    [markRead, runPending],
  );

  const handleAcceptDuel = useCallback(
    async (record: NotificationRecord) => {
      const payload = record.payload as Record<string, any>;
      const id = payload?.inviteId;
      if (!id) return;
      await runPending(actionKey.acceptDuel(record.id), async () => {
        try {
          const res = await api.acceptDuelInvite(String(id));
          await markRead(record.id);
          const roomCode = res.invite.match?.roomCode;
          if (roomCode) navigate(`/duel/${encodeURIComponent(roomCode)}`);
          setOpen(false);
        } catch {
          /* ignore */
        }
      });
    },
    [markRead, navigate, runPending],
  );

  const handleDenyDuel = useCallback(
    async (record: NotificationRecord) => {
      const payload = record.payload as Record<string, any>;
      const id = payload?.inviteId;
      if (!id) return;
      await runPending(actionKey.denyDuel(record.id), async () => {
        try {
          await api.denyDuelInvite(String(id));
          await markRead(record.id);
        } catch {
          /* ignore */
        }
      });
    },
    [markRead, runPending],
  );

  const handleMarkAllRead = useCallback(async () => {
    await runPending(actionKey.markAll, markAllRead);
  }, [markAllRead, runPending]);

  const handleRequestOsPermission = useCallback(async () => {
    await runPending(actionKey.osPermission, async () => {
      await requestOsPermission();
    });
  }, [requestOsPermission, runPending]);

  return (
    <div className={styles.root} ref={rootRef}>
      <button
        type="button"
        className={styles.button}
        onClick={() => setOpen((v) => !v)}
        aria-label="Notifications"
        aria-expanded={open}
      >
        <BellIcon />
        <AnimatePresence initial={false}>
          {unread > 0 && (
            <motion.span
              key="badge"
              className={styles.badge}
              aria-hidden
              initial={reduceMotion ? false : { scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { scale: 0, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 520, damping: 26, mass: 0.6 }}
            >
              {!reduceMotion && (
                <AnimatePresence initial={false}>
                  <motion.span
                    key={pingKey}
                    className={styles.badgePing}
                    aria-hidden
                    initial={{ scale: 1, opacity: 0.55 }}
                    animate={{ scale: 2.4, opacity: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.7, ease: 'easeOut' }}
                  />
                </AnimatePresence>
              )}
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={badgeLabel}
                  className={styles.badgeCount}
                  initial={reduceMotion ? false : { y: -9, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={reduceMotion ? { opacity: 0 } : { y: 9, opacity: 0 }}
                  transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
                >
                  {badgeLabel}
                </motion.span>
              </AnimatePresence>
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      <span className={styles.srOnly} aria-live="polite" aria-atomic="true">
        {unread > 0 ? `${unread} unread notification${unread === 1 ? '' : 's'}` : ''}
      </span>

      <AnimatePresence>
        {open && (
          <motion.div
            className={styles.dropdown}
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.2, 0, 0, 1] }}
          >
            <div className={styles.dropdownHeader}>
              <span className={styles.dropdownTitle}>Notifications</span>
              <button
                type="button"
                className={styles.dropdownAction}
                onClick={handleMarkAllRead}
                disabled={unread === 0 || isPending(actionKey.markAll)}
                data-loading={isPending(actionKey.markAll) ? 'true' : undefined}
                aria-busy={isPending(actionKey.markAll) || undefined}
              >
                Mark all read
              </button>
            </div>

            {osPermission === 'default' && (
              <div className={styles.permBanner}>
                <span>Want a heads-up even when TypeReal is closed?</span>
                <button
                  type="button"
                  className={styles.permButton}
                  onClick={handleRequestOsPermission}
                  disabled={isPending(actionKey.osPermission)}
                  data-loading={isPending(actionKey.osPermission) ? 'true' : undefined}
                  aria-busy={isPending(actionKey.osPermission) || undefined}
                >
                  Turn on
                </button>
              </div>
            )}

            <div className={styles.list}>
              {loading && notifications.length === 0 ? (
                <div className={styles.empty}>Loading…</div>
              ) : notifications.length === 0 ? (
                <div className={styles.empty}>
                  Nothing to read yet. Race a friend and that will change.
                </div>
              ) : (
                notifications.map((n) => (
                  <NotificationItem
                    key={n.id}
                    record={n}
                    onClick={() => handleItemClick(n)}
                    onAcceptFriend={() => handleAcceptFriend(n)}
                    onDenyFriend={() => handleDenyFriend(n)}
                    onAcceptDuel={() => handleAcceptDuel(n)}
                    onDenyDuel={() => handleDenyDuel(n)}
                    acceptFriendBusy={isPending(actionKey.acceptFriend(n.id))}
                    denyFriendBusy={isPending(actionKey.denyFriend(n.id))}
                    acceptDuelBusy={isPending(actionKey.acceptDuel(n.id))}
                    denyDuelBusy={isPending(actionKey.denyDuel(n.id))}
                    onRemove={() => removeNotification(n.id)}
                  />
                ))
              )}
            </div>

            <div className={styles.dropdownHeader} style={{ borderTop: '1px solid var(--tr-color-border)', borderBottom: 0 }}>
              <Link
                to="/friends"
                className={styles.dropdownAction}
                onClick={() => setOpen(false)}
              >
                Open friends →
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface ItemProps {
  record: NotificationRecord;
  onClick: () => void;
  onAcceptFriend: () => void;
  onDenyFriend: () => void;
  onAcceptDuel: () => void;
  onDenyDuel: () => void;
  acceptFriendBusy: boolean;
  denyFriendBusy: boolean;
  acceptDuelBusy: boolean;
  denyDuelBusy: boolean;
  onRemove: () => void;
}

function NotificationItem({
  record,
  onClick,
  onAcceptFriend,
  onDenyFriend,
  onAcceptDuel,
  onDenyDuel,
  acceptFriendBusy,
  denyFriendBusy,
  acceptDuelBusy,
  denyDuelBusy,
  onRemove,
}: ItemProps) {
  const { title, body } = describeNotification(record);
  const isUnread = !record.readAt;
  const isFriendRequest = record.kind === 'friend_request';
  const isDuelInvite = record.kind === 'duel_invite';
  const hasActions = isUnread && (isFriendRequest || isDuelInvite);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onClick(); }}
      className={styles.item}
    >
      <span className={isUnread ? styles.unreadDot : styles.unreadDotEmpty} aria-hidden />
      <div className={styles.itemBody}>
        <span className={styles.itemTitle}>{title}</span>
        <span className={styles.itemDesc}>{body}</span>
      </div>
      <div className={styles.itemMeta}>
        <span className={styles.itemTime}>{formatRelative(record.createdAt)}</span>
        <button
          type="button"
          className={styles.removeButton}
          aria-label="Remove notification"
          title="Remove"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
        >
          <RemoveIcon />
        </button>
      </div>

      {hasActions && (
        <div className={styles.itemActions} onClick={(e) => e.stopPropagation()}>
          {isFriendRequest && (
            <>
              <button
                type="button"
                className={styles.actionPrimary}
                onClick={onAcceptFriend}
                disabled={acceptFriendBusy || denyFriendBusy}
                data-loading={acceptFriendBusy ? 'true' : undefined}
                aria-busy={acceptFriendBusy || undefined}
              >
                {acceptFriendBusy ? 'Accepting' : 'Accept'}
              </button>
              <button
                type="button"
                className={styles.actionSecondary}
                onClick={onDenyFriend}
                disabled={acceptFriendBusy || denyFriendBusy}
                data-loading={denyFriendBusy ? 'true' : undefined}
                aria-busy={denyFriendBusy || undefined}
              >
                {denyFriendBusy ? 'Denying' : 'Deny'}
              </button>
            </>
          )}
          {isDuelInvite && (
            <>
              <button
                type="button"
                className={styles.actionPrimary}
                onClick={onAcceptDuel}
                disabled={acceptDuelBusy || denyDuelBusy}
                data-loading={acceptDuelBusy ? 'true' : undefined}
                aria-busy={acceptDuelBusy || undefined}
              >
                {acceptDuelBusy ? 'Joining' : 'Race'}
              </button>
              <button
                type="button"
                className={styles.actionSecondary}
                onClick={onDenyDuel}
                disabled={acceptDuelBusy || denyDuelBusy}
                data-loading={denyDuelBusy ? 'true' : undefined}
                aria-busy={denyDuelBusy || undefined}
              >
                {denyDuelBusy ? 'Declining' : 'Decline'}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function formatRelative(iso: string) {
  const now = Date.now();
  const then = new Date(iso).getTime();
  const sec = Math.max(0, Math.floor((now - then) / 1000));
  if (sec < 45) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d`;
  return new Date(iso).toLocaleDateString();
}

function BellIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M8 1.5a3.5 3.5 0 0 0-3.5 3.5v2.25c0 .8-.32 1.57-.88 2.13L3 10h10l-.62-.62A3.01 3.01 0 0 1 11.5 7.25V5A3.5 3.5 0 0 0 8 1.5Z" />
      <path d="M6.5 12a1.5 1.5 0 0 0 3 0" />
    </svg>
  );
}

function RemoveIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
      <path d="M4 4l8 8" />
      <path d="M12 4l-8 8" />
    </svg>
  );
}
