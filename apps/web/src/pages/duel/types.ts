import type { MatchRecord } from '../../lib/api';

export type DuelMode = MatchRecord['mode'];
export type QuoteLength = 'short' | 'medium' | 'long';
export type CodeLang = 'javascript' | 'python' | 'rust' | 'go';
export type ExpireReason = 'creator' | 'idle';
export type ExpireAck = { ok: true } | { ok: false; error: string };
