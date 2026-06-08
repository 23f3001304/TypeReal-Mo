/**
 * TypeReal API surface. All HTTP traffic from the web app goes through here.
 *
 * Calls go through a single `ApiClient` instance — see `./client.ts` for
 * the fetch + ETag cache implementation. Types live in `./types.ts`.
 *
 * The exported `api` object preserves the flat call-site shape
 * (`api.submitTest(...)`, `api.myFriends()`) used across the rest of the
 * codebase; the methods are simply grouped by resource here for readability.
 */

import { API_BASE, ApiError, apiClient } from './client';
import type {
  BrowserPushSubscription,
  BuiltInTheme,
  DuelInviteRecord,
  FriendRequestRecord,
  FriendSummary,
  GhostRun,
  MatchRecord,
  Me,
  NotificationRecord,
  PublicUser,
  TestListRecord,
  TestMode,
  TestRecord,
  TestSubmission,
  TestSummary,
  ThemeTokens,
  UserTheme,
} from './types';

export { ApiClient, ApiError, API_BASE, apiClient } from './client';
export type * from './types';

function qs(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

const client = apiClient;
const NETWORK_RETRY_DELAY_MS = 250;

async function retryNetworkOnce<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 0) throw err;
    await new Promise((resolve) => setTimeout(resolve, NETWORK_RETRY_DELAY_MS));
    return run();
  }
}

const auth = {
  me: () => client.get<{ user: PublicUser | null }>('/api/auth/me'),

  emailRequest: (email: string, mode: 'login' | 'signup') =>
    client.post<{ ok: true }>('/api/auth/email/request', { email, mode }),

  emailVerify: (token: string) =>
    client.post<{ user: PublicUser }>('/api/auth/email/verify', { token }),

  firebaseAuth: (idToken: string) =>
    client.post<{ user: PublicUser }>('/api/auth/firebase', { idToken }),

  logout: () => client.post<{ ok: true }>('/api/auth/logout'),

  googleStartUrl: () => `${API_BASE}/api/auth/google`,
};

const tests = {
  /** Submit a finished test. Returns { id } on save, { skipped } when dropped. */
  submitTest: (sub: TestSubmission) =>
    client.post<{ id: string | null; skipped: string | null }>('/api/tests', sub),

  /** Logged-in user's history. */
  myTests: (opts: { limit?: number; mode?: TestMode } = {}) =>
    client.get<{ tests: TestListRecord[] }>(`/api/tests/me${qs({ limit: opts.limit, mode: opts.mode })}`),

  /** Logged-in user's aggregate stats. Calculated in the DB, not React. */
  myTestSummary: (opts: { mode?: TestMode } = {}) =>
    client.get<{ summary: TestSummary }>(`/api/tests/me/summary${qs({ mode: opts.mode })}`),

  /** Dashboard read: compact aggregate stats + recent rows in one round trip. */
  myTestOverview: (opts: { recentLimit?: number } = {}) =>
    client.get<{ summary: TestSummary; recent: TestListRecord[] }>(
      `/api/tests/me/overview${qs({ recentLimit: opts.recentLimit })}`,
    ),

  /** Public single-test detail (for share URLs). */
  testById: (id: string) => client.get<{ test: TestRecord }>(`/api/tests/${id}`),

  /** Best previous run for ghost mode replay. Returns { ghost: null } if none. */
  bestGhost: (opts: { mode: TestMode; fingerprint?: string }) =>
    client.get<{ ghost: GhostRun | null }>(
      `/api/tests/me/ghost${qs({ mode: opts.mode, fingerprint: opts.fingerprint })}`,
    ),
};

const matches = {
  createMatch: (opts: { mode?: MatchRecord['mode']; modeParams?: Record<string, unknown> } = {}) =>
    client.post<{ match: MatchRecord }>('/api/matches', opts),

  matchByCode: (roomCode: string) =>
    client.get<{ match: MatchRecord }>(`/api/matches/${encodeURIComponent(roomCode)}`),

  expireMatch: (roomCode: string) =>
    client.delete<{ match: MatchRecord }>(`/api/matches/${encodeURIComponent(roomCode)}`),
};

const themes = {
  builtInThemes: () => client.get<{ themes: BuiltInTheme[] }>('/api/themes/builtin'),

  myThemes: () => client.get<{ themes: UserTheme[] }>('/api/themes/me'),

  publicTheme: (id: string) =>
    client.get<{ theme: UserTheme }>(`/api/themes/public/${encodeURIComponent(id)}`),

  saveTheme: (theme: { id?: string; name: string; tokens: ThemeTokens; isPublic?: boolean }) =>
    client.post<{ theme: UserTheme }>('/api/themes', theme),

  importTheme: (id: string, name: string) =>
    client.post<{ theme: UserTheme; imported: boolean }>(
      `/api/themes/${encodeURIComponent(id)}/import`,
      { name },
    ),

  deleteTheme: (id: string) => client.delete<{ ok: true }>(`/api/themes/${id}`),
};

const me = {
  getMe: () => client.get<{ me: Me }>('/api/me'),

  regenerateFriendCode: () =>
    client.post<{ friendCode: string }>('/api/me/friend-code/regenerate'),
};

const friends = {
  myFriends: () => client.get<{ friends: FriendSummary[] }>('/api/friends'),

  unfriend: (friendId: string) =>
    retryNetworkOnce(() => client.post<{ ok: true }>(`/api/friends/${encodeURIComponent(friendId)}/unfriend`)),

  friendRequests: () =>
    client.get<{ incoming: FriendRequestRecord[]; outgoing: FriendRequestRecord[] }>(
      '/api/friends/requests',
    ),

  sendFriendRequest: (friendCode: string, message?: string) =>
    client.post<{ request: FriendRequestRecord; accepted?: boolean }>(
      '/api/friends/requests',
      { friendCode, message },
    ),

  acceptFriendRequest: (id: string) =>
    client.post<{ request: FriendRequestRecord }>(
      `/api/friends/requests/${encodeURIComponent(id)}/accept`,
    ),

  denyFriendRequest: (id: string) =>
    client.post<{ request: FriendRequestRecord }>(
      `/api/friends/requests/${encodeURIComponent(id)}/deny`,
    ),

  cancelFriendRequest: (id: string) =>
    client.post<{ request: FriendRequestRecord }>(
      `/api/friends/requests/${encodeURIComponent(id)}/cancel`,
    ),

  friendBestRun: (friendId: string, opts: { mode: TestMode; modeParams?: Record<string, unknown> }) =>
    client.get<{ best: GhostRun | null }>(
      `/api/friends/${encodeURIComponent(friendId)}/best${qs({
        mode: opts.mode,
        modeParams: opts.modeParams ? JSON.stringify(opts.modeParams) : undefined,
      })}`,
    ),
};

const duelInvites = {
  sendDuelInvite: (opts: {
    friendId: string;
    mode?: MatchRecord['mode'];
    modeParams?: Record<string, unknown>;
  }) => client.post<{ invite: DuelInviteRecord }>('/api/duel-invites', opts),

  myDuelInvites: () =>
    client.get<{ incoming: DuelInviteRecord[]; outgoing: DuelInviteRecord[] }>(
      '/api/duel-invites',
    ),

  acceptDuelInvite: (id: string) =>
    client.post<{ invite: DuelInviteRecord }>(
      `/api/duel-invites/${encodeURIComponent(id)}/accept`,
    ),

  denyDuelInvite: (id: string) =>
    client.post<{ invite: DuelInviteRecord }>(
      `/api/duel-invites/${encodeURIComponent(id)}/deny`,
    ),

  cancelDuelInvite: (id: string) =>
    client.post<{ invite: DuelInviteRecord }>(
      `/api/duel-invites/${encodeURIComponent(id)}/cancel`,
    ),
};

const notifications = {
  notifications: () =>
    client.get<{ notifications: NotificationRecord[]; unread: number }>('/api/notifications'),

  unreadNotificationCount: () =>
    client.get<{ unread: number }>('/api/notifications/unread-count'),

  markNotificationRead: (id: string) =>
    client.post<{ updated: number; removed?: string[] }>(
      `/api/notifications/${encodeURIComponent(id)}/read`,
    ),

  markAllNotificationsRead: () =>
    client.post<{ updated: number; removed?: string[] }>('/api/notifications/read-all'),

  deleteNotification: (id: string) =>
    client.delete<{ deleted: number }>(`/api/notifications/${encodeURIComponent(id)}`),

  pushPublicKey: () =>
    client.get<{ publicKey: string | null }>('/api/notifications/push/public-key'),

  savePushSubscription: (subscription: BrowserPushSubscription) =>
    client.post<{ ok: true }>('/api/notifications/push/subscribe', subscription),

  deletePushSubscription: (endpoint: string) =>
    client.delete<{ deleted: number }>('/api/notifications/push/subscribe', { endpoint }),
};

export const api = {
  ...auth,
  ...tests,
  ...matches,
  ...themes,
  ...me,
  ...friends,
  ...duelInvites,
  ...notifications,
};
