import { randomBytes, randomInt } from 'node:crypto';
import { WIKI_WORDS } from './wikiWords.generated.js';

const CORE_WORDS = [
  'the', 'be', 'of', 'and', 'a', 'to', 'in', 'he', 'have', 'it',
  'that', 'for', 'they', 'with', 'as', 'not', 'on', 'she', 'at', 'by',
  'this', 'we', 'you', 'do', 'but', 'from', 'or', 'which', 'one', 'would',
  'all', 'will', 'there', 'say', 'who', 'make', 'when', 'can', 'more', 'if',
  'no', 'man', 'out', 'other', 'so', 'what', 'time', 'up', 'go', 'about',
  'than', 'into', 'could', 'state', 'only', 'new', 'year', 'some', 'take', 'come',
  'these', 'know', 'see', 'use', 'get', 'like', 'then', 'first', 'any', 'work',
  'now', 'may', 'such', 'give', 'over', 'think', 'most', 'even', 'find', 'day',
  'also', 'after', 'way', 'many', 'must', 'look', 'before', 'great', 'back', 'through',
  'long', 'where', 'much', 'should', 'well', 'people', 'down', 'own', 'just', 'because',
  'good', 'each', 'those', 'feel', 'seem', 'how', 'high', 'too', 'place', 'little',
  'world', 'very', 'still', 'nation', 'hand', 'old', 'life', 'tell', 'write', 'become',
  'here', 'show', 'house', 'both', 'between', 'need', 'mean', 'call', 'develop', 'under',
  'last', 'right', 'move', 'thing', 'general', 'school', 'never', 'same', 'another', 'begin',
  'while', 'number', 'part', 'turn', 'real', 'leave', 'might', 'want', 'point', 'form',
  'off', 'child', 'few', 'small', 'since', 'against', 'ask', 'late', 'home', 'interest',
  'large', 'person', 'end', 'open', 'public', 'follow', 'during', 'present', 'without', 'again',
  'hold', 'govern', 'around', 'possible', 'head', 'consider', 'word', 'program', 'problem', 'however',
  'lead', 'system', 'set', 'order', 'eye', 'plan', 'run', 'keep', 'face', 'fact',
  'group', 'play', 'stand', 'increase', 'early', 'course', 'change', 'help', 'line', 'type',
];

const EXTRA_CORE_WORDS = [
  'archive', 'article', 'browser', 'capital', 'century', 'channel', 'culture', 'desktop',
  'digital', 'display', 'edition', 'engine', 'feature', 'gesture', 'history', 'human',
  'language', 'library', 'machine', 'measure', 'network', 'pattern', 'primary', 'process',
  'project', 'publish', 'quality', 'request', 'research', 'response', 'science', 'section',
  'service', 'session', 'software', 'station', 'storage', 'subject', 'surface', 'terminal',
  'texture', 'throughput', 'timeline', 'variable', 'version', 'viewport', 'workflow',
  'architecture', 'asynchronous', 'authentication', 'biographical', 'collaboration',
  'configuration', 'distribution', 'encyclopedia', 'implementation', 'infrastructure',
  'international', 'mathematical', 'microinteraction', 'representation', 'synchronization',
  'typographical', 'visualization',
  "don't", "can't", "it's", "you're", "we're", "they're", "doesn't", "won't",
  'type-safe', 'real-time', 'end-to-end', 'state-of-the-art', 'quote;', 'value;',
  'ready?', 'done!', 'comma,', 'period.', 'key:', '"quoted"', "'single'",
  'config.value', 'user_id', 'read/write',
];

const QUOTES = {
  short: [
    'Simplicity is the ultimate sophistication.',
    'Small moves, repeated, become speed.',
    'The details are not details. They make the design.',
  ],
  medium: [
    'Make it work, then make it right, then make it fast.',
    'The best way to predict the future is to invent it.',
    'Typing is only partly speed; the rest is rhythm under pressure.',
  ],
  long: [
    'Programs must be written for people to read, and only incidentally for machines to execute.',
    'A race is honest when both people see the same track and the clock belongs to neither of them.',
    'The interface should become quiet at the exact moment the work becomes difficult.',
  ],
} as const;

const CODE = {
  javascript: [
    `const sum = (arr) => arr.reduce((a, b) => a + b, 0);`,
    `async function fetchJson(url) { const r = await fetch(url); if (!r.ok) throw new Error(r.statusText); return r.json(); }`,
    `Object.entries(obj).filter(([, v]) => v != null).map(([k]) => k);`,
    `for (const [i, item] of items.entries()) console.log(i, item);`,
    `const next = users.filter((u) => u.active).sort((a, b) => b.score - a.score);`,
  ],
  python: [
    `result = [x * 2 for x in nums if x > 0]`,
    `with open(path, "r", encoding="utf-8") as f: data = json.load(f)`,
    `for index, item in enumerate(items): print(index, item)`,
    `counts = {key: values.count(key) for key in set(values)}`,
    `async def fetch_json(session, url): return await (await session.get(url)).json()`,
  ],
  rust: [
    `let total: i32 = nums.iter().filter(|&&n| n > 0).sum();`,
    `let name = user.name.as_deref().unwrap_or("anonymous");`,
    `for (index, item) in items.iter().enumerate() { println!("{index}: {item}"); }`,
    `let parsed: Config = serde_json::from_str(&raw)?;`,
    `if let Some(value) = cache.get(&key) { return Ok(value.clone()); }`,
  ],
  go: [
    `if err := json.Unmarshal(data, &out); err != nil { return err }`,
    `for i, item := range items { fmt.Println(i, item) }`,
    `ctx, cancel := context.WithTimeout(context.Background(), time.Second); defer cancel()`,
    `sort.Slice(users, func(i, j int) bool { return users[i].Score > users[j].Score })`,
    `value, ok := cache[key]; if !ok { return nil, fmt.Errorf("missing key") }`,
  ],
} as const;

export const MATCH_MODES = ['words', 'quote', 'numbers', 'code'] as const;
export const QUOTE_LENGTHS = ['short', 'medium', 'long'] as const;
export const CODE_LANGS = ['javascript', 'python', 'rust', 'go'] as const;
export const WORD_DIFFICULTIES = ['easy', 'medium', 'hard', 'expert', 'mixed'] as const;

export type MatchMode = (typeof MATCH_MODES)[number];
type QuoteLength = (typeof QUOTE_LENGTHS)[number];
type CodeLang = (typeof CODE_LANGS)[number];
type PassageDifficulty = (typeof WORD_DIFFICULTIES)[number];
type WordDifficulty = Exclude<PassageDifficulty, 'mixed'>;

interface WordEntry {
  word: string;
  difficulty: WordDifficulty;
  score: number;
}

export interface MatchOptions {
  mode: MatchMode;
  modeParams: Record<string, unknown>;
}

export function createRoomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += alphabet[randomInt(0, alphabet.length)];
  }
  return out;
}

export function createSeed() {
  return randomBytes(12).toString('hex');
}

const WORD_CORPUS = buildCorpus();

export function normaliseMatchOptions(
  modeInput: unknown,
  modeParamsInput: unknown,
): MatchOptions {
  const mode = isOneOf(MATCH_MODES, modeInput) ? modeInput : 'words';
  const source = isRecord(modeParamsInput) ? modeParamsInput : {};

  if (mode === 'quote') {
    return {
      mode,
      modeParams: {
        length: isOneOf(QUOTE_LENGTHS, source.length) ? source.length : 'medium',
      },
    };
  }

  if (mode === 'numbers') {
    return {
      mode,
      modeParams: {
        count: clampNumber(source.count, 10, 50, 25),
      },
    };
  }

  if (mode === 'code') {
    return {
      mode,
      modeParams: {
        lang: isOneOf(CODE_LANGS, source.lang) ? source.lang : 'javascript',
        lines: clampNumber(source.lines ?? source.count, 3, 20, 10),
      },
    };
  }

  return {
    mode,
    modeParams: {
      count: clampNumber(source.count, 10, 100, 25),
      difficulty: isOneOf(WORD_DIFFICULTIES, source.difficulty)
        ? source.difficulty
        : 'medium',
    },
  };
}

function hashSeed(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: string) {
  let a = hashSeed(seed);
  return () => {
    a += 0x6D2B79F5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickFrom<T>(items: readonly T[], next: () => number) {
  return items[Math.floor(next() * items.length)]!;
}

export function buildMatchPassage(
  mode: MatchMode,
  modeParams: Record<string, unknown>,
  seed: string,
) {
  const next = rng(seed);

  if (mode === 'quote') {
    const length = isOneOf(QUOTE_LENGTHS, modeParams.length)
      ? modeParams.length
      : 'medium';
    return `"${pickFrom(QUOTES[length], next)}"`;
  }

  if (mode === 'numbers') {
    const count = clampNumber(modeParams.count, 10, 50, 25);
    const chunks: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const len = 1 + Math.floor(next() * 4);
      let n = '';
      for (let j = 0; j < len; j += 1) n += String(Math.floor(next() * 10));
      chunks.push(n);
    }
    return chunks.join(' ');
  }

  if (mode === 'code') {
    const lines = clampNumber(modeParams.lines ?? modeParams.count, 3, 20, 10);
    const lang = isOneOf(CODE_LANGS, modeParams.lang)
      ? modeParams.lang
      : 'javascript';
    const pool = [...CODE[lang]];
    const out: string[] = [];
    for (let i = 0; i < lines; i += 1) {
      if (pool.length === 0) pool.push(...CODE[lang]);
      const idx = Math.floor(next() * pool.length);
      out.push(pool.splice(idx, 1)[0]!);
    }
    return out.join('\n');
  }

  const count = clampNumber(modeParams.count, 10, 100, 25);
  const difficulty = isOneOf(WORD_DIFFICULTIES, modeParams.difficulty)
    ? modeParams.difficulty
    : 'medium';
  const pool = poolForDifficulty(difficulty);
  const words: string[] = [];
  for (let i = 0; i < count; i += 1) words.push(pickFrom(pool, next).word);
  return words.join(' ');
}

function buildCorpus(): WordEntry[] {
  const seen = new Set<string>();
  const out: WordEntry[] = [];
  const add = (entry: WordEntry) => {
    const word = normaliseWord(entry.word);
    if (!word || seen.has(word)) return;
    seen.add(word);
    out.push({ ...entry, word });
  };

  for (const word of [...CORE_WORDS, ...EXTRA_CORE_WORDS]) {
    const score = scoreWord(word);
    add({
      word,
      score,
      difficulty: wordDifficultyLabel(word),
    });
  }

  for (const entry of WIKI_WORDS) {
    add({
      word: entry.word,
      score: entry.score,
      difficulty: entry.difficulty,
    });
  }

  return out;
}

function poolForDifficulty(difficulty: PassageDifficulty) {
  if (difficulty === 'mixed') return WORD_CORPUS;
  const pool = WORD_CORPUS.filter((entry) => entry.difficulty === difficulty);
  return pool.length > 0 ? pool : WORD_CORPUS;
}

function wordDifficultyLabel(word: string): WordDifficulty {
  const score = scoreWord(word);
  if (score <= 4) return 'easy';
  if (score <= 8) return 'medium';
  if (score <= 12) return 'hard';
  return 'expert';
}

function normaliseWord(word: string) {
  const cleaned = word
    .toLowerCase()
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, '');

  if (!/[a-z]/.test(cleaned)) return '';
  return /^[a-z"'][a-z0-9"'._/;:,.!?-]{1,24}$/.test(cleaned) ? cleaned : '';
}

function scoreWord(word: string) {
  const token = normaliseWord(word);
  const letters = token.replace(/[^a-z]/g, '');
  const hardChars = (letters.match(/[jqxzvkwy]/g) ?? []).length;
  const uncommonPairs = (letters.match(/qu|x|zz|ck|ph|ght|tion|ough/g) ?? []).length;
  const uniqueChars = new Set(letters).size;
  const lengthLoad = Math.max(0, letters.length - 4);
  const specialChars = (token.match(/[^a-z0-9]/g) ?? []).length;
  const shiftedSymbols = (token.match(/["?!:_.\/]/g) ?? []).length;
  const terminalPunctuation = /[;:,.!?]$/.test(token) ? 1 : 0;
  const boundaryQuotes = (/^["']/.test(token) ? 1 : 0) + (/["']$/.test(token) ? 1 : 0);
  const internalMarks = (token.match(/[a-z]['._/-][a-z]/g) ?? []).length;
  const punctuationLoad =
    specialChars * 2.3 +
    shiftedSymbols * 1.5 +
    terminalPunctuation * 2 +
    boundaryQuotes * 1.4 +
    internalMarks * 1.2;

  return lengthLoad + hardChars * 1.6 + uncommonPairs * 1.4 + uniqueChars * 0.18 + punctuationLoad;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isOneOf<const T extends readonly string[]>(
  values: T,
  value: unknown,
): value is T[number] {
  return typeof value === 'string' && (values as readonly string[]).includes(value);
}

function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
) {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}
