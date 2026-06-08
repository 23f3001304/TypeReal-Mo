/**
 * Shared API types. Kept in one file because most of them are referenced from
 * multiple resource modules and from a lot of UI code; chasing them across
 * files would cost more than the file is worth in size.
 */

// ---------- common ----------

export interface PublicUser {
  id: string;
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
}

// ---------- tests ----------

export type TestMode =
  | 'time' | 'words' | 'quote' | 'zen' | 'numbers' | 'code' | 'custom';

export interface TestTick {
  t: number;
  wpm: number;
  rawWpm: number;
  errors: number;
}

export interface TestSubmission {
  mode: TestMode;
  modeParams: Record<string, unknown>;
  language?: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency?: number;
  charsCorrect: number;
  charsIncorrect: number;
  charsExtra?: number;
  charsMissed?: number;
  errors: number;
  duration: number;
  chartData: TestTick[];
}

export interface TestRecord extends Omit<TestSubmission, 'chartData' | 'charsExtra' | 'charsMissed' | 'consistency'> {
  id: string;
  consistency: number;
  charsExtra: number;
  charsMissed: number;
  chartData: TestTick[];
  createdAt: string;
}

export type TestListRecord = Omit<TestRecord, 'chartData'>;

export interface TestSummary {
  bestWpm: number;
  avgWpm: number;
  bestAcc: number;
  bestWpmAcc: number;
  totalTests: number;
  totalSec: number;
}

/** Minimum payload Ghost mode needs to replay your best run. */
export interface GhostRun {
  id:           string;
  mode:         TestMode;
  modeParams:   Record<string, unknown>;
  wpm:          number;
  rawWpm:       number;
  accuracy:     number;
  duration:     number;
  charsCorrect: number;
  charsTyped:   number;
  chartData:    TestTick[];
  createdAt:    string;
}

// ---------- matches / duels ----------

export interface MatchPlayer {
  slot: 'A' | 'B';
  id: string;
  displayName: string;
  avatarUrl: string | null;
  isYou: boolean;
}

export interface DuelResult {
  userId: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  errors: number;
  time: number;
  valid: boolean;
}

export interface MatchRecord {
  id: string;
  roomCode: string;
  ownerId?: string;
  mode: 'words' | 'quote' | 'numbers' | 'code';
  modeParams: Record<string, unknown>;
  passage: string;
  status: 'WAITING' | 'ACTIVE' | 'FINISHED' | 'ABANDONED' | 'EXPIRED';
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  players: MatchPlayer[];
  results: DuelResult[];
  winner: string | null;
}

export interface MatchProgress {
  userId: string;
  cursorIndex: number;
  errorCount: number;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  progress: number;
  state: 'waiting' | 'ready' | 'typing' | 'finished' | 'away';
}

export interface MatchState {
  id: string;
  roomCode: string;
  passage: string;
  mode: MatchRecord['mode'];
  modeParams: Record<string, unknown>;
  status: MatchRecord['status'];
  startedAt: string | null;
  ownerId: string;
  isOwner: boolean;
  countdownStarted: boolean;
  youId: string | null;
  players: Array<{
    id: string;
    displayName: string;
    avatarUrl: string | null;
    ready: boolean;
    connected: boolean;
    state: MatchProgress['state'];
    cursorIndex: number;
    errorCount: number;
    wpm: number;
    rawWpm: number;
    accuracy: number;
    progress: number;
    finished: boolean;
    result: DuelResult | null;
    isYou: boolean;
  }>;
}

// ---------- themes ----------

export interface ThemeTokens {
  bg: string; surface: string; surface2: string; surface3: string;
  fg: string; fgMuted: string; fgDim: string;
  border: string; borderStrong: string;
  accent: string; success: string; error: string; warning: string;
  opponent: string;
  ghost: string;
}

export interface BuiltInTheme {
  id: string;
  name: string;
  tag: string;
  tokens: ThemeTokens;
}

export interface UserTheme {
  id: string;
  name: string;
  slug: string | null;
  isPublic: boolean;
  isBuiltIn: boolean;
  tokens: ThemeTokens;
  createdAt: string;
  updatedAt: string;
}

// ---------- me / friends / duel invites ----------

export interface Me {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  email: string | null;
  friendCode: string;
}

export interface FriendSummary {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  bestWpm: number | null;
  bestAccuracy: number | null;
  bestMode: string | null;
  bestAt: string | null;
}

export interface FriendRequestRecord {
  id: string;
  fromId: string;
  toId: string;
  status: 'PENDING' | 'ACCEPTED' | 'DENIED' | 'CANCELED';
  message: string | null;
  createdAt: string;
  resolvedAt: string | null;
  from?: { id: string; displayName: string; avatarUrl: string | null };
  to?:   { id: string; displayName: string; avatarUrl: string | null };
}

export interface DuelInviteRecord {
  id: string;
  fromId: string;
  toId: string;
  matchId: string;
  status: 'PENDING' | 'ACCEPTED' | 'DENIED' | 'EXPIRED' | 'CANCELED';
  expiresAt: string;
  createdAt: string;
  resolvedAt: string | null;
  from?: { id: string; displayName: string; avatarUrl: string | null };
  to?:   { id: string; displayName: string; avatarUrl: string | null };
  match?: { id: string; roomCode: string; mode: string; status: string };
}

// ---------- notifications ----------

export type NotificationKind =
  | 'friend_request'
  | 'friend_accepted'
  | 'friend_denied'
  | 'duel_invite'
  | 'duel_invite_accepted'
  | 'duel_invite_denied'
  | 'duel_invite_expired';

export interface NotificationRecord {
  id: string;
  kind: NotificationKind;
  payload: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

export interface BrowserPushSubscription {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
}
