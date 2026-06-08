/**
 * ApiClient — the only place that touches `fetch` and the ETag cache.
 *
 * Wraps the API base URL, JSON request/response handling, the manual ETag
 * cache (used to make repeated GETs cheap during a session), and error
 * normalisation. Resource modules (auth, tests, themes, ...) hold their own
 * `ApiClient` instance and expose typed methods on top of it.
 */

function defaultApiBase(): string {
  if (typeof window !== 'undefined' && window.location.hostname !== 'localhost') {
    return 'https://backend.typereal.coehemang.dev';
  }
  return 'http://localhost:4000';
}

export const API_BASE =
  (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ??
  defaultApiBase();

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public body?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface CachedResult {
  etag: string;
  status: number;
  contentType: string;
  body: unknown;
  storedAt: number;
}

const CACHE_PREFIX = 'typereal:api-etag:';
const MAX_STORED_CACHE_CHARS = 750_000;

/**
 * Two-layer ETag cache: in-memory `Map` per page lifetime, and `sessionStorage`
 * so reloads keep the headers warm. Cache invalidation is best-effort — quota
 * or privacy-mode failures should never break the UX.
 */
class EtagCache {
  private memory = new Map<string, CachedResult>();

  read(url: string): CachedResult | null {
    const hit = this.memory.get(url);
    if (hit) return hit;
    if (typeof window === 'undefined') return null;

    try {
      const raw = window.sessionStorage.getItem(this.key(url));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as CachedResult;
      if (!parsed || typeof parsed.etag !== 'string') return null;
      this.memory.set(url, parsed);
      return parsed;
    } catch {
      return null;
    }
  }

  write(url: string, result: CachedResult): void {
    this.memory.set(url, result);
    if (typeof window === 'undefined') return;

    try {
      const raw = JSON.stringify(result);
      if (raw.length > MAX_STORED_CACHE_CHARS) return;
      window.sessionStorage.setItem(this.key(url), raw);
    } catch {
      /* opportunistic */
    }
  }

  clear(): void {
    this.memory.clear();
    if (typeof window === 'undefined') return;

    try {
      const stale: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i += 1) {
        const key = window.sessionStorage.key(i);
        if (key?.startsWith(CACHE_PREFIX)) stale.push(key);
      }
      for (const key of stale) window.sessionStorage.removeItem(key);
    } catch {
      /* opportunistic */
    }
  }

  private key(url: string) {
    return `${CACHE_PREFIX}${url}`;
  }
}

export class ApiClient {
  private cache = new EtagCache();

  constructor(public readonly base: string = API_BASE) {}

  url(path: string): string {
    return `${this.base}${path}`;
  }

  get<T>(path: string): Promise<T> {
    return this.request<T>(path);
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>(path, {
      method: 'POST',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  delete<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>(path, {
      method: 'DELETE',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const url = this.url(path);
    const hasBody = init.body !== undefined && init.body !== null;
    const headers = new Headers(init.headers);
    if (hasBody && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const isGet = (init.method ?? 'GET').toUpperCase() === 'GET' && !hasBody;
    const canCache = isGet && this.isSameOrigin(url);
    const cached = canCache ? this.cache.read(url) : null;
    if (cached?.etag && !headers.has('If-None-Match')) {
      headers.set('If-None-Match', cached.etag);
    }

    let res: Response;
    try {
      res = await fetch(url, { ...init, headers, credentials: 'include' });
    } catch (err) {
      const wasCanceled =
        typeof DOMException !== 'undefined' &&
        err instanceof DOMException &&
        err.name === 'AbortError';
      const message =
        wasCanceled
          ? 'Request was canceled.'
          : 'Network request failed. Check your connection and try again.';
      throw new ApiError(0, message);
    }

    if (res.status === 304 && cached) return cached.body as T;

    const contentType = res.headers.get('content-type') ?? '';
    const body = contentType.includes('application/json')
      ? await res.json().catch(() => null)
      : await res.text().catch(() => null);

    if (!res.ok) {
      const message =
        (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
          ? body.error
          : null) ?? `Request failed (${res.status})`;
      throw new ApiError(res.status, message, body);
    }

    const etag = res.headers.get('etag');
    if (canCache && etag) {
      this.cache.write(url, { etag, status: res.status, contentType, body, storedAt: Date.now() });
    } else if (!isGet) {
      this.cache.clear();
    }

    return body as T;
  }

  private isSameOrigin(url: string): boolean {
    if (typeof window === 'undefined') return false;
    try {
      return new URL(url).origin === window.location.origin;
    } catch {
      return false;
    }
  }
}

export const apiClient = new ApiClient();
