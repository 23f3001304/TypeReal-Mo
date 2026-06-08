import type { Socket } from 'socket.io-client';
import type {
  MatchProgress,
  MatchRecord,
  MatchState,
} from '../../lib/api';
import type { ExpireAck } from './types';

export const ZERO_PROGRESS: MatchProgress = {
  userId: '',
  cursorIndex: 0,
  errorCount: 0,
  wpm: 0,
  rawWpm: 0,
  accuracy: 100,
  progress: 0,
  state: 'waiting',
};

export function playerProgress(player: MatchState['players'][number]): MatchProgress {
  return {
    userId: player.id,
    cursorIndex: player.cursorIndex,
    errorCount: player.errorCount,
    wpm: player.wpm,
    rawWpm: player.rawWpm,
    accuracy: player.accuracy,
    progress: player.progress,
    state: player.state,
  };
}

export function isExpiredStatus(status: MatchRecord['status'] | null | undefined) {
  return status === 'EXPIRED' || status === 'ABANDONED';
}

export function expireRoomOverSocket(socket: Socket) {
  return new Promise<ExpireAck>((resolve) => {
    const timeout = window.setTimeout(() => {
      resolve({ ok: false, error: 'Could not delete duel room.' });
    }, 5000);

    socket.emit('match:expire', {}, (response: ExpireAck) => {
      window.clearTimeout(timeout);
      resolve(response);
    });
  });
}

export function stateLabel(state: MatchProgress['state']) {
  if (state === 'ready') return 'ready';
  if (state === 'typing') return 'racing';
  if (state === 'finished') return 'finished';
  if (state === 'away') return 'away';
  return 'waiting';
}

export function formatElapsed(sec: number) {
  const total = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}
