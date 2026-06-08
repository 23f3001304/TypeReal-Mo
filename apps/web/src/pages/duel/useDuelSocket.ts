/**
 * `useDuelSocket` — wraps all socket.io plumbing for the duel room.
 *
 * Pulls a large chunk of effects + handlers out of Duel.tsx so the page can
 * focus on UI composition. The hook owns the socket lifecycle (connect on
 * mount with `roomCode`, disconnect on unmount) and the event handlers; the
 * page provides state setters via the options bag.
 */

import { useCallback, useEffect, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  API_BASE,
  type DuelResult,
  type MatchProgress,
  type MatchRecord,
  type MatchState,
} from '../../lib/api';
import { ZERO_PROGRESS, playerProgress } from './helpers';
import type { ExpireReason } from './types';

export interface DuelSocketHandlers {
  setState: (next: MatchState | ((prev: MatchState | null) => MatchState | null)) => void;
  setMatch: (updater: (prev: MatchRecord | null) => MatchRecord | null) => void;
  setSelfProgress: (next: MatchProgress | ((prev: MatchProgress) => MatchProgress)) => void;
  setOpponentProgress: (next: MatchProgress | ((prev: MatchProgress) => MatchProgress)) => void;
  setCountdown: (next: number | null) => void;
  setNotice: (next: string | null) => void;
  setError: (next: string | null) => void;
  setResults: (next: DuelResult[]) => void;
  setWinner: (next: string | null) => void;
  onExpired: (reason?: ExpireReason) => void;
}

export interface DuelSocket {
  connect: (code: string) => void;
  disconnect: () => void;
  emit: (event: string, payload?: unknown) => void;
  isConnected: () => boolean;
  socketRef: React.MutableRefObject<Socket | null>;
}

export function useDuelSocket(handlers: DuelSocketHandlers): DuelSocket {
  const socketRef = useRef<Socket | null>(null);
  const handlersRef = useRef(handlers);
  useEffect(() => { handlersRef.current = handlers; });

  const connect = useCallback((code: string) => {
    socketRef.current?.disconnect();
    const socket = io(`${API_BASE}/match`, { withCredentials: true });
    socketRef.current = socket;

    socket.on('connect', () => socket.emit('match:join', { roomCode: code }));

    socket.on('match:state', (snapshot: MatchState) => {
      const h = handlersRef.current;
      h.setState(snapshot);
      h.setMatch((prev) => prev ? {
        ...prev,
        ownerId: snapshot.ownerId,
        mode: snapshot.mode,
        modeParams: snapshot.modeParams,
        passage: snapshot.passage,
        status: snapshot.status,
        startedAt: snapshot.startedAt,
      } : prev);
      const self = snapshot.players.find((p) => p.isYou || p.id === snapshot.youId);
      const opponent = snapshot.players.find((p) => p.id !== self?.id);
      h.setSelfProgress(self ? playerProgress(self) : ZERO_PROGRESS);
      h.setOpponentProgress(opponent ? playerProgress(opponent) : ZERO_PROGRESS);
    });

    socket.on('match:countdown', ({ secondsRemaining }: { secondsRemaining: number }) => {
      handlersRef.current.setCountdown(secondsRemaining);
      handlersRef.current.setNotice(null);
    });

    socket.on('match:start', ({ passage }: { startedAt: string; passage: string }) => {
      const h = handlersRef.current;
      h.setCountdown(null);
      h.setResults([]);
      h.setWinner(null);
      const startingProgress = (prev: MatchProgress): MatchProgress => ({
        ...prev,
        cursorIndex: 0, errorCount: 0, wpm: 0, rawWpm: 0, accuracy: 100,
        progress: 0, state: 'typing',
      });
      h.setSelfProgress(startingProgress);
      h.setOpponentProgress(startingProgress);
      h.setState((prev) => prev ? { ...prev, passage, status: 'ACTIVE' } : prev);
    });

    socket.on('match:progress',          (p: MatchProgress) => handlersRef.current.setSelfProgress(p));
    socket.on('match:opponent_progress', (p: MatchProgress) => handlersRef.current.setOpponentProgress(p));

    socket.on('match:end', (payload: { winner: string | null; results: DuelResult[] }) => {
      const h = handlersRef.current;
      h.setWinner(payload.winner);
      h.setResults(payload.results);
      h.setState((prev) => prev ? { ...prev, status: 'FINISHED' } : prev);
    });

    socket.on('match:expired', (payload: { reason?: ExpireReason }) => {
      handlersRef.current.onExpired(payload.reason);
    });

    socket.on('match:opponent_left', () => {
      handlersRef.current.setNotice('Opponent disconnected. Their status will update if they do not reconnect.');
    });

    socket.on('match:error', (payload: { error: string }) => {
      handlersRef.current.setError(payload.error);
      if (/expired/i.test(payload.error)) handlersRef.current.onExpired('idle');
    });
  }, []);

  const disconnect = useCallback(() => {
    socketRef.current?.disconnect();
    socketRef.current = null;
  }, []);

  const emit = useCallback((event: string, payload?: unknown) => {
    socketRef.current?.emit(event, payload);
  }, []);

  const isConnected = useCallback(() => Boolean(socketRef.current?.connected), []);

  return { connect, disconnect, emit, isConnected, socketRef };
}
