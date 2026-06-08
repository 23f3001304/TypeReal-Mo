import { WIKI_WORDS } from './wikiWords.generated';
import {
  WORD_DIFFICULTIES,
  type PassageDifficulty,
  type WordDifficulty,
} from './wordDifficulty';

export {
  WORD_DIFFICULTIES,
  WORD_DIFFICULTY_STORAGE_KEY,
  isPassageDifficulty,
  readStoredWordDifficulty,
  type PassageDifficulty,
  type WordDifficulty,
} from './wordDifficulty';

export interface WordEntry {
  word: string;
  difficulty: WordDifficulty;
  score: number;
  source: 'core' | 'wikipedia';
  sourcePage?: string;
}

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

const WORD_CORPUS: WordEntry[] = buildCorpus();

export function wordDifficultyLabel(word: string): WordDifficulty {
  const score = scoreWord(word);
  if (score <= 4) return 'easy';
  if (score <= 8) return 'medium';
  if (score <= 12) return 'hard';
  return 'expert';
}

export function pickPassage(
  wordCount = 30,
  difficulty: PassageDifficulty = 'medium',
): string {
  const pool = poolForDifficulty(difficulty);
  const words: string[] = [];
  for (let i = 0; i < wordCount; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    words.push(pool[idx]!.word);
  }
  return words.join(' ');
}

export function wordCorpusSummary() {
  return WORD_DIFFICULTIES.map((difficulty) => ({
    difficulty,
    count: poolForDifficulty(difficulty).length,
  }));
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
      source: 'core',
    });
  }

  for (const entry of WIKI_WORDS) {
    add({
      word: entry.word,
      score: entry.score,
      difficulty: entry.difficulty,
      source: 'wikipedia',
      sourcePage: entry.sourcePage,
    });
  }

  return out;
}

function poolForDifficulty(difficulty: PassageDifficulty) {
  if (difficulty === 'mixed') return WORD_CORPUS;
  const pool = WORD_CORPUS.filter((entry) => entry.difficulty === difficulty);
  return pool.length > 0 ? pool : WORD_CORPUS;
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

/**
 * Quote pool - short curated set for v0. When the API ships
 * /api/quotes/random, swap pickQuote() to fetch.
 */
type QuoteLength = 'short' | 'medium' | 'long' | 'thicc';

const QUOTES: Record<QuoteLength, string[]> = {
  short: [
    'The only way to do great work is to love what you do.',
    'Simplicity is the ultimate sophistication.',
    'Make it work, then make it right, then make it fast.',
  ],
  medium: [
    'The best way to predict the future is to invent it. Inventing the future is hard, but watching others do it is harder.',
    'Programs must be written for people to read, and only incidentally for machines to execute. Treat code as a letter to a future stranger.',
    'A user interface is like a joke. If you have to explain it, it is not that good. Build the thing that does not need a manual on the desk.',
  ],
  long: [
    'A typing test is the rare interface where the user is the system and the system is the keyboard. Everything that fits between those two ends should disappear into the background, leaving only the words on the page and the click of the keys under your fingers, the way it has been for fifty years.',
    'The point of a keyboard is not the keys. It is the absence of friction. A good interface is the same. You do not notice the chrome, the bezels, the loading states. You notice the feeling of momentum, of words appearing where you meant them, of numbers ticking up because of something you did in the world rather than something the machine decided to show you.',
  ],
  thicc: [
    'In typography there is a long-standing argument about whether type should be invisible or whether type should be felt. Invisible type, the argument goes, is the type the reader does not notice; felt type is the type that gives the page a voice. The truth, of course, is that they are the same argument. Type that is felt without being noticed is the highest aim, and the difference between the two ends is so narrow that most designers walk the line for an entire career without ever standing on either side of it. The same is true of interfaces. The best ones disappear so cleanly that you forget you are using them at all, and the second-best ones make their presence known so confidently that you wonder how you ever lived without that particular set of decisions.',
  ],
};

export function pickQuote(length: QuoteLength = 'medium'): string {
  const pool = QUOTES[length];
  const text = pool[Math.floor(Math.random() * pool.length)]!;
  // Quotes are wrapped in straight " " so the user actually types the marks.
  return `"${text}"`;
}

export type { QuoteLength };

/**
 * Numbers mode - emits short runs of digits separated by spaces.
 * Lengths weighted toward 1-4 digits so it stays human-typeable.
 */
export function pickNumbers(count = 30): string {
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const len = 1 + Math.floor(Math.random() * 4); // 1..4 digits
    let n = '';
    for (let j = 0; j < len; j++) {
      n += String(Math.floor(Math.random() * 10));
    }
    out.push(n);
  }
  return out.join(' ');
}

/**
 * Programming mode - curated snippet pool. Each entry is a single line so
 * we can concatenate to whatever target length the user picks.
 */
type CodeLang = 'javascript' | 'python' | 'rust' | 'go';

const CODE: Record<CodeLang, string[]> = {
  javascript: [
    `const sum = (arr) => arr.reduce((a, b) => a + b, 0);`,
    `function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }`,
    `async function fetchJson(url) { const r = await fetch(url); if (!r.ok) throw new Error(r.statusText); return r.json(); }`,
    `const isEven = (n) => n % 2 === 0;`,
    `Array.from({ length: 10 }, (_, i) => i * i);`,
    `const memo = new Map(); function fib(n) { if (memo.has(n)) return memo.get(n); const v = n < 2 ? n : fib(n - 1) + fib(n - 2); memo.set(n, v); return v; }`,
    `Object.entries(obj).filter(([k, v]) => v != null).map(([k]) => k);`,
    `for (const [i, item] of items.entries()) console.log(i, item);`,
  ],
  python: [
    `def fib(n): return n if n < 2 else fib(n-1) + fib(n-2)`,
    `with open('data.json') as f: data = json.load(f)`,
    `result = [x * 2 for x in nums if x > 0]`,
    `def chunked(seq, n): return [seq[i:i+n] for i in range(0, len(seq), n)]`,
    `class Stack: def __init__(self): self.items = []`,
    `from functools import reduce; total = reduce(lambda a, b: a + b, nums, 0)`,
    `pairs = sorted(zip(keys, values), key=lambda p: p[1], reverse=True)`,
  ],
  rust: [
    `fn main() { let xs: Vec<i32> = (1..=5).collect(); println!("{:?}", xs); }`,
    `let total: i32 = nums.iter().filter(|&&n| n > 0).sum();`,
    `impl Display for Point { fn fmt(&self, f: &mut Formatter) -> fmt::Result { write!(f, "({}, {})", self.x, self.y) } }`,
    `let mut counts = HashMap::new(); for word in text.split_whitespace() { *counts.entry(word).or_insert(0) += 1; }`,
    `match opt { Some(v) => println!("got {}", v), None => println!("nothing") }`,
    `fn parse(s: &str) -> Result<u32, ParseIntError> { s.trim().parse() }`,
  ],
  go: [
    `func add(a, b int) int { return a + b }`,
    `for i, v := range nums { if v > 0 { sum += v; counts[i]++ } }`,
    `type Point struct { X, Y float64 }`,
    `if err := json.Unmarshal(data, &out); err != nil { return err }`,
    `ch := make(chan int, 5); go func() { for i := 0; i < 5; i++ { ch <- i }; close(ch) }()`,
    `func max(a, b int) int { if a > b { return a }; return b }`,
  ],
};

export function pickCode(language?: CodeLang): string {
  const pool = language ? CODE[language] : Object.values(CODE).flat();
  return pool[Math.floor(Math.random() * pool.length)]!;
}

/**
 * Build a multi-line code passage by concatenating distinct snippets with
 * newlines between them. Used by the "lines" sub-mode.
 */
export function pickCodeLines(language: CodeLang, lineCount: number): string {
  const pool = [...CODE[language]];
  const out: string[] = [];
  for (let i = 0; i < lineCount; i++) {
    if (pool.length === 0) pool.push(...CODE[language]);
    const idx = Math.floor(Math.random() * pool.length);
    out.push(pool.splice(idx, 1)[0]!);
  }
  return out.join('\n');
}

export type { CodeLang };
