/**
 * Section-level renderers for the Friends page. Each one is a small,
 * self-contained block (header + list) so the page can stay a flat
 * composition without inline JSX walls.
 */

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import type { DuelInviteRecord, FriendRequestRecord, FriendSummary } from '../../lib/api';
import { formatExpires, sectionVariants } from './helpers';
import styles from './Friends.module.css';

interface SectionShellProps {
  num: string;
  title: string;
  meta?: string;
  children: ReactNode;
}

export interface PendingFriendActions {
  acceptFriend: (id: string) => boolean;
  denyFriend: (id: string) => boolean;
  cancelFriend: (id: string) => boolean;
  unfriend: (id: string) => boolean;
  sendDuel: (id: string) => boolean;
  acceptDuel: (id: string) => boolean;
  denyDuel: (id: string) => boolean;
  cancelDuel: (id: string) => boolean;
}

const noPending = () => false;
const defaultPending: PendingFriendActions = {
  acceptFriend: noPending,
  denyFriend: noPending,
  cancelFriend: noPending,
  unfriend: noPending,
  sendDuel: noPending,
  acceptDuel: noPending,
  denyDuel: noPending,
  cancelDuel: noPending,
};

function SectionShell({ num, title, meta, children }: SectionShellProps) {
  return (
    <motion.section
      className={styles.section}
      initial="hidden"
      animate="visible"
      variants={sectionVariants}
    >
      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>
          <span className={styles.sectionNum}>{num}</span>
          <span>{title}</span>
        </h2>
        {meta && <span className={styles.sectionMeta}>{meta}</span>}
      </div>
      {children}
    </motion.section>
  );
}

function Avatar({ name }: { name: string }) {
  return <span className={styles.avatar}>{name[0]?.toUpperCase() ?? '?'}</span>;
}

interface NetworkButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  busy?: boolean;
  busyLabel?: string;
}

function NetworkButton({
  busy = false,
  busyLabel,
  disabled,
  className,
  children,
  ...rest
}: NetworkButtonProps) {
  return (
    <button
      type="button"
      className={className}
      disabled={disabled || busy}
      data-loading={busy ? 'true' : undefined}
      aria-busy={busy || undefined}
      {...rest}
    >
      {busy && busyLabel ? busyLabel : children}
    </button>
  );
}

interface DuelIncomingProps {
  num: string;
  invites: DuelInviteRecord[];
  pending?: PendingFriendActions;
  onAccept: (invite: DuelInviteRecord) => void;
  onDeny: (invite: DuelInviteRecord) => void;
}

export function DuelIncomingSection({ num, invites, pending = defaultPending, onAccept, onDeny }: DuelIncomingProps) {
  return (
    <SectionShell num={num} title="Duel invites for you" meta={`${invites.length} pending`}>
      <div className={styles.list}>
        {invites.map((invite) => {
          const name = invite.from?.displayName ?? 'Someone';
          const accepting = pending.acceptDuel(invite.id);
          const denying = pending.denyDuel(invite.id);
          return (
            <div key={invite.id} className={styles.row}>
              <Avatar name={name} />
              <div className={styles.rowBody}>
                <span className={styles.rowName}>{name}</span>
                <span className={styles.rowMeta}>
                  <span>{invite.match?.mode ?? 'WORDS'}</span>
                  <span>EXPIRES {formatExpires(invite.expiresAt)}</span>
                </span>
              </div>
              <div className={styles.rowActions}>
                <NetworkButton
                  className={`${styles.button} ${styles.buttonPrimary}`}
                  onClick={() => onAccept(invite)}
                  busy={accepting}
                  disabled={denying}
                  busyLabel="Joining"
                >
                  Race
                </NetworkButton>
                <NetworkButton
                  className={styles.button}
                  onClick={() => onDeny(invite)}
                  busy={denying}
                  disabled={accepting}
                  busyLabel="Declining"
                >
                  Decline
                </NetworkButton>
              </div>
            </div>
          );
        })}
      </div>
    </SectionShell>
  );
}

interface IncomingRequestsProps {
  num: string;
  requests: FriendRequestRecord[];
  pending?: PendingFriendActions;
  onAccept: (id: string) => void;
  onDeny: (id: string) => void;
}

export function IncomingRequestsSection({ num, requests, pending = defaultPending, onAccept, onDeny }: IncomingRequestsProps) {
  return (
    <SectionShell num={num} title="Friend requests for you" meta={`${requests.length} waiting`}>
      <div className={styles.list}>
        {requests.map((req) => {
          const name = req.from?.displayName ?? 'Someone';
          const accepting = pending.acceptFriend(req.id);
          const denying = pending.denyFriend(req.id);
          return (
            <div key={req.id} className={styles.row}>
              <Avatar name={name} />
              <div className={styles.rowBody}>
                <span className={styles.rowName}>{name}</span>
                {req.message && <span className={styles.rowMeta}><span>“{req.message}”</span></span>}
              </div>
              <div className={styles.rowActions}>
                <NetworkButton
                  className={`${styles.button} ${styles.buttonPrimary}`}
                  onClick={() => onAccept(req.id)}
                  busy={accepting}
                  disabled={denying}
                  busyLabel="Accepting"
                >
                  Accept
                </NetworkButton>
                <NetworkButton
                  className={styles.button}
                  onClick={() => onDeny(req.id)}
                  busy={denying}
                  disabled={accepting}
                  busyLabel="Denying"
                >
                  Deny
                </NetworkButton>
              </div>
            </div>
          );
        })}
      </div>
    </SectionShell>
  );
}

interface OutgoingRequestsProps {
  num: string;
  requests: FriendRequestRecord[];
  pending?: PendingFriendActions;
  onCancel: (id: string) => void;
}

export function OutgoingRequestsSection({ num, requests, pending = defaultPending, onCancel }: OutgoingRequestsProps) {
  return (
    <SectionShell num={num} title="Requests you sent" meta={`${requests.length} pending`}>
      <div className={styles.list}>
        {requests.map((req) => {
          const name = req.to?.displayName ?? 'Someone';
          const canceling = pending.cancelFriend(req.id);
          return (
            <div key={req.id} className={styles.row}>
              <Avatar name={name} />
              <div className={styles.rowBody}>
                <span className={styles.rowName}>{name}</span>
                <span className={styles.rowMeta}><span>Waiting for them</span></span>
              </div>
              <div className={styles.rowActions}>
                <NetworkButton
                  className={`${styles.button} ${styles.buttonGhost}`}
                  onClick={() => onCancel(req.id)}
                  busy={canceling}
                  busyLabel="Canceling"
                >
                  Cancel
                </NetworkButton>
              </div>
            </div>
          );
        })}
      </div>
    </SectionShell>
  );
}

interface DuelOutgoingProps {
  num: string;
  invites: DuelInviteRecord[];
  pending?: PendingFriendActions;
  onCancel: (invite: DuelInviteRecord) => void;
}

export function DuelOutgoingSection({ num, invites, pending = defaultPending, onCancel }: DuelOutgoingProps) {
  return (
    <SectionShell num={num} title="Duels you sent" meta={`${invites.length} pending`}>
      <div className={styles.list}>
        {invites.map((invite) => {
          const name = invite.to?.displayName ?? 'Someone';
          const canceling = pending.cancelDuel(invite.id);
          return (
            <div key={invite.id} className={styles.row}>
              <Avatar name={name} />
              <div className={styles.rowBody}>
                <span className={styles.rowName}>{name}</span>
                <span className={styles.rowMeta}>
                  <span>{invite.match?.mode ?? 'WORDS'}</span>
                  <span>EXPIRES {formatExpires(invite.expiresAt)}</span>
                </span>
              </div>
              <div className={styles.rowActions}>
                {invite.match?.roomCode && (
                  <Link to={`/duel/${invite.match.roomCode}`} className={styles.button}>Open room</Link>
                )}
                <NetworkButton
                  className={`${styles.button} ${styles.buttonGhost}`}
                  onClick={() => onCancel(invite)}
                  busy={canceling}
                  busyLabel="Canceling"
                >
                  Cancel
                </NetworkButton>
              </div>
            </div>
          );
        })}
      </div>
    </SectionShell>
  );
}

interface FriendsListProps {
  num: string;
  friends: FriendSummary[];
  loading: boolean;
  pending?: PendingFriendActions;
  onDuel: (friendId: string) => void;
  onUnfriend: (friendId: string, name: string) => void;
}

export function FriendsListSection({ num, friends, loading, pending = defaultPending, onDuel, onUnfriend }: FriendsListProps) {
  return (
    <SectionShell num={num} title="Your friends" meta={String(friends.length)}>
      {loading ? (
        <div className={styles.emptyRow}>Loading…</div>
      ) : friends.length === 0 ? (
        <div className={styles.emptyRow}>
          No friends yet. Share your code above and that will change.
        </div>
      ) : (
        <div className={styles.list}>
          {friends.map((f) => {
            const sendingDuel = pending.sendDuel(f.id);
            const unfriending = pending.unfriend(f.id);
            return (
              <div key={f.id} className={styles.row}>
                <Avatar name={f.displayName} />
                <div className={styles.rowBody}>
                  <span className={styles.rowName}>{f.displayName}</span>
                  <span className={styles.rowMeta}>
                    {f.bestWpm != null ? <span>BEST {Math.round(f.bestWpm)} WPM</span> : <span>NO RUNS YET</span>}
                    {f.bestMode && <span>{f.bestMode.toUpperCase()}</span>}
                  </span>
                </div>
                <div className={styles.rowActions}>
                  <Link to={`/race/${f.id}`} className={styles.button}>Race their best</Link>
                  <NetworkButton
                    className={`${styles.button} ${styles.buttonPrimary}`}
                    onClick={() => onDuel(f.id)}
                    busy={sendingDuel}
                    disabled={unfriending}
                    busyLabel="Inviting"
                  >
                    Duel
                  </NetworkButton>
                  <NetworkButton
                    className={`${styles.button} ${styles.buttonGhost}`}
                    onClick={() => onUnfriend(f.id, f.displayName)}
                    busy={unfriending}
                    disabled={sendingDuel}
                    busyLabel="Removing"
                  >
                    Unfriend
                  </NetworkButton>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </SectionShell>
  );
}
