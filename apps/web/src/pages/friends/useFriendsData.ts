/**
 * Fetch + cache the four collections that the Friends page renders:
 * the current user (`me`), the friends list, friend requests (in/out),
 * and duel invites (in/out). Exposes a single `reload()` so callers can
 * refresh everything after a mutation.
 */

import { useCallback, useEffect, useState } from 'react';
import {
  api,
  ApiError,
  type DuelInviteRecord,
  type FriendRequestRecord,
  type FriendSummary,
  type Me,
} from '../../lib/api';

export interface FriendsData {
  me: Me | null;
  friends: FriendSummary[];
  incoming: FriendRequestRecord[];
  outgoing: FriendRequestRecord[];
  duelIncoming: DuelInviteRecord[];
  duelOutgoing: DuelInviteRecord[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  setError: (e: string | null) => void;
  setMe: (updater: (prev: Me | null) => Me | null) => void;
  removeFriend: (id: string) => void;
}

export function useFriendsData(enabled: boolean): FriendsData {
  const [me, setMeState] = useState<Me | null>(null);
  const [friends, setFriends] = useState<FriendSummary[]>([]);
  const [incoming, setIncoming] = useState<FriendRequestRecord[]>([]);
  const [outgoing, setOutgoing] = useState<FriendRequestRecord[]>([]);
  const [duelIncoming, setDuelIncoming] = useState<DuelInviteRecord[]>([]);
  const [duelOutgoing, setDuelOutgoing] = useState<DuelInviteRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [meRes, friendsRes, requestsRes, invitesRes] = await Promise.all([
        api.getMe(),
        api.myFriends(),
        api.friendRequests(),
        api.myDuelInvites(),
      ]);
      setMeState(meRes.me);
      setFriends(friendsRes.friends);
      setIncoming(requestsRes.incoming);
      setOutgoing(requestsRes.outgoing);
      setDuelIncoming(invitesRes.incoming);
      setDuelOutgoing(invitesRes.outgoing);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load friends.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    reload();
  }, [enabled, reload]);

  const setMe = useCallback((updater: (prev: Me | null) => Me | null) => {
    setMeState(updater);
  }, []);

  const removeFriend = useCallback((id: string) => {
    setFriends((prev) => prev.filter((friend) => friend.id !== id));
  }, []);

  return {
    me, friends, incoming, outgoing, duelIncoming, duelOutgoing,
    loading, error, reload, setError, setMe, removeFriend,
  };
}
