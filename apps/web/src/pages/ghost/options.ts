/**
 * Ghost-specific options that aren't shared by Test/Race: just the replay
 * playback mode and its localStorage key. The pill row constants and live
 * stats helpers live in `lib/typingMode.ts`.
 */

import type { GhostReplayMode } from '../../lib/ghost';

export const REPLAY_MODES: Array<{ id: GhostReplayMode; label: string }> = [
  { id: 'steady', label: 'steady' },
  { id: 'snapshot', label: 'snapshot' },
];

export const REPLAY_MODE_STORAGE = 'tr_ghost_replay_mode';

export function readReplayMode(): GhostReplayMode {
  if (typeof window === 'undefined') return 'steady';
  const raw = localStorage.getItem(REPLAY_MODE_STORAGE);
  return raw === 'snapshot' || raw === 'steady' ? raw : 'steady';
}
