import type { Server } from 'socket.io';

export type MatchNamespace = ReturnType<Server['of']>;
export type CharState = 'untyped' | 'correct' | 'incorrect';

export interface PlayerRuntime {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  ready: boolean;
  cursorIndex: number;
  errorCount: number;
  correctCount: number;
  typedCount: number;
  keystrokes: { k: string; t: number; c: boolean }[];
  charStates: CharState[];
  sockets: Set<string>;
  finished: boolean;
  finishedAt: number | null;
  result: PlayerResult | null;
}

export interface PlayerResult {
  userId: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  errors: number;
  time: number;
  valid: boolean;
}

export interface MatchRuntime {
  matchId: string;
  roomCode: string;
  roomName: string;
  ownerId: string;
  passage: string;
  mode: string;
  modeParams: Record<string, unknown>;
  status: string;
  startedAt: number | null;
  countdownStarted: boolean;
  lastActivityAt: number;
  lastPersistedActivityAt: number;
  idleTimer: ReturnType<typeof setTimeout> | null;
  players: Map<string, PlayerRuntime>;
}

export type MatchExpireReason = 'creator' | 'idle';
export type MatchExpireAck = (payload: { ok: true } | { ok: false; error: string }) => void;
