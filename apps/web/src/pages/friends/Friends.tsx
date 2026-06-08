import { useCallback, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AppNav } from '../../components/app-nav';
import { ThemeWidget } from '../../components/theme-widget';
import { useUser } from '../../hooks/useUser';
import { useNotifications } from '../../contexts/notifications';
import { usePendingActions } from '../../hooks/usePendingActions';
import { api, ApiError, type DuelInviteRecord } from '../../lib/api';
import { AddFriendForm } from './AddFriendForm';
import { FriendCodeSection } from './FriendCodeSection';
import { sectionVariants } from './helpers';
import {
  DuelIncomingSection,
  DuelOutgoingSection,
  FriendsListSection,
  IncomingRequestsSection,
  OutgoingRequestsSection,
} from './sections';
import { useFriendsData } from './useFriendsData';
import styles from './Friends.module.css';

const actionKey = {
  acceptFriend: (id: string) => `friend-request:accept:${id}`,
  denyFriend: (id: string) => `friend-request:deny:${id}`,
  cancelFriend: (id: string) => `friend-request:cancel:${id}`,
  unfriend: (id: string) => `friend:unfriend:${id}`,
  sendDuel: (id: string) => `duel:send:${id}`,
  acceptDuel: (id: string) => `duel:accept:${id}`,
  denyDuel: (id: string) => `duel:deny:${id}`,
  cancelDuel: (id: string) => `duel:cancel:${id}`,
};

export default function Friends() {
  const navigate = useNavigate();
  const { user, loading: userLoading } = useUser();
  const { refresh: refreshNotifications } = useNotifications();
  const data = useFriendsData(!!user);
  const { isPending, runPending } = usePendingActions();

  useEffect(() => {
    if (!userLoading && !user) navigate('/login', { replace: true });
  }, [userLoading, user, navigate]);

  const reloadAfterAction = useCallback(async () => {
    await Promise.all([data.reload(), refreshNotifications()]);
  }, [data, refreshNotifications]);

  // const refreshAfterMutation = useCallback(() => {
  //   void Promise.allSettled([data.reload(), refreshNotifications()]);
  // }, [data, refreshNotifications]);

  const inviteUrl = useMemo(() => {
    if (!data.me || typeof window === 'undefined') return '';
    return `${window.location.origin}/friends/add/${data.me.friendCode}`;
  }, [data.me]);

  const handleErr = useCallback(
    (msg: string, err: unknown) => {
      data.setError(err instanceof ApiError ? err.message : msg);
    },
    [data],
  );

  const runNetworkAction = useCallback(
    async (key: string, errorMessage: string, action: () => Promise<void>) => {
      await runPending(key, async () => {
        data.setError(null);
        try {
          await action();
        } catch (e) {
          handleErr(errorMessage, e);
        }
      });
    },
    [data, handleErr, runPending],
  );

  const pendingActions = useMemo(() => ({
    acceptFriend: (id: string) => isPending(actionKey.acceptFriend(id)),
    denyFriend: (id: string) => isPending(actionKey.denyFriend(id)),
    cancelFriend: (id: string) => isPending(actionKey.cancelFriend(id)),
    unfriend: (id: string) => isPending(actionKey.unfriend(id)),
    sendDuel: (id: string) => isPending(actionKey.sendDuel(id)),
    acceptDuel: (id: string) => isPending(actionKey.acceptDuel(id)),
    denyDuel: (id: string) => isPending(actionKey.denyDuel(id)),
    cancelDuel: (id: string) => isPending(actionKey.cancelDuel(id)),
  }), [isPending]);

  const handleAccept = (id: string) => runNetworkAction(
    actionKey.acceptFriend(id),
    'Could not accept.',
    async () => {
      await api.acceptFriendRequest(id);
      await reloadAfterAction();
    },
  );

  const handleDeny = (id: string) => runNetworkAction(
    actionKey.denyFriend(id),
    'Could not deny.',
    async () => {
      await api.denyFriendRequest(id);
      await reloadAfterAction();
    },
  );

  const handleCancel = (id: string) => runNetworkAction(
    actionKey.cancelFriend(id),
    'Could not cancel.',
    async () => {
      await api.cancelFriendRequest(id);
      await reloadAfterAction();
    },
  );

  const handleUnfriend  = async (friendId: string, name: string) => {
    if (isPending(actionKey.unfriend(friendId))) return;
    if (!confirm(`Unfriend ${name}?`)) return;
    await runNetworkAction(
      actionKey.unfriend(friendId),
      'Could not unfriend.',
      async () => {
        await api.unfriend(friendId);
        data.removeFriend(friendId);
        // refreshAfterMutation();
      },
    );
  };

  const handleDuelInvite = async (friendId: string) => {
    await runNetworkAction(
      actionKey.sendDuel(friendId),
      'Could not send duel invite.',
      async () => {
        const res = await api.sendDuelInvite({ friendId, mode: 'words', modeParams: { count: 25 } });
        const code = res.invite.match?.roomCode;
        if (code) navigate(`/duel/${encodeURIComponent(code)}`);
      },
    );
  };

  const handleAcceptDuel = async (invite: DuelInviteRecord) => {
    await runNetworkAction(
      actionKey.acceptDuel(invite.id),
      'Could not accept the duel.',
      async () => {
        const res = await api.acceptDuelInvite(invite.id);
        await refreshNotifications();
        const code = res.invite.match?.roomCode;
        if (code) navigate(`/duel/${encodeURIComponent(code)}`);
      },
    );
  };

  const handleDenyDuel = (invite: DuelInviteRecord) => runNetworkAction(
    actionKey.denyDuel(invite.id),
    'Could not deny.',
    async () => {
      await api.denyDuelInvite(invite.id);
      await reloadAfterAction();
    },
  );

  const handleCancelDuel = (invite: DuelInviteRecord) => runNetworkAction(
    actionKey.cancelDuel(invite.id),
    'Could not cancel.',
    async () => {
      await api.cancelDuelInvite(invite.id);
      await reloadAfterAction();
    },
  );

  if (userLoading || !user) {
    return (
      <div className={styles.page}>
        <AppNav current="friends" />
        <div className={styles.emptyRow}>Loading…</div>
      </div>
    );
  }

  // Section numbers stay contiguous as conditional sections hide and show.
  let n = 0;
  const next = () => String(++n).padStart(2, '0');

  return (
    <div className={styles.page}>
      <ThemeWidget isLoggedIn={true} />
      <AppNav current="friends" />

      <motion.section
        className={styles.heading}
        initial="hidden"
        animate="visible"
        variants={sectionVariants}
      >
        <span className={styles.eyebrow}>Friends</span>
        <h1 className={styles.title}>Add a friend, send a duel, race their best.</h1>
        <p className={styles.sub}>
          Share your code or your invite link with someone, accept theirs back, and you can race
          each other live or compare against your saved bests. Requests must be accepted on both
          sides. Refuse one and the door stays closed.
        </p>
      </motion.section>

      <FriendCodeSection
        me={data.me}
        inviteUrl={inviteUrl}
        sectionNum={next()}
        onMeUpdate={data.setMe}
        onError={data.setError}
      />

      <AddFriendForm sectionNum={next()} onAfterAction={reloadAfterAction} />

      {data.duelIncoming.length > 0 && (
        <DuelIncomingSection
          num={next()}
          invites={data.duelIncoming}
          pending={pendingActions}
          onAccept={handleAcceptDuel}
          onDeny={handleDenyDuel}
        />
      )}

      {data.incoming.length > 0 && (
        <IncomingRequestsSection
          num={next()}
          requests={data.incoming}
          pending={pendingActions}
          onAccept={handleAccept}
          onDeny={handleDeny}
        />
      )}

      {data.outgoing.length > 0 && (
        <OutgoingRequestsSection
          num={next()}
          requests={data.outgoing}
          pending={pendingActions}
          onCancel={handleCancel}
        />
      )}

      {data.duelOutgoing.length > 0 && (
        <DuelOutgoingSection
          num={next()}
          invites={data.duelOutgoing}
          pending={pendingActions}
          onCancel={handleCancelDuel}
        />
      )}

      <FriendsListSection
        num={next()}
        friends={data.friends}
        loading={data.loading}
        pending={pendingActions}
        onDuel={handleDuelInvite}
        onUnfriend={handleUnfriend}
      />

      {data.error && <div className={styles.formError}>{data.error}</div>}
    </div>
  );
}
