interface ApiWorkerRequest {
  id: number;
  url: string;
  init: {
    method?: string;
    headers?: Record<string, string>;
    body?: BodyInit | null;
  };
}

interface ApiWorkerResponse {
  id: number;
  ok: boolean;
  status: number;
  contentType: string;
  body: unknown;
  error?: string;
}

self.addEventListener('message', (event: MessageEvent<ApiWorkerRequest>) => {
  void handleRequest(event.data);
});

async function handleRequest(message: ApiWorkerRequest) {
  const { id, url, init } = message;
  try {
    const res = await fetch(url, {
      ...init,
      credentials: 'include',
    });
    const contentType = res.headers.get('content-type') ?? '';
    const body = contentType.includes('application/json')
      ? await res.json().catch(() => null)
      : await res.text().catch(() => null);

    post({
      id,
      ok: res.ok,
      status: res.status,
      contentType,
      body,
    });
  } catch (err) {
    post({
      id,
      ok: false,
      status: 0,
      contentType: '',
      body: null,
      error: err instanceof Error ? err.message : 'Network error',
    });
  }
}

function post(message: ApiWorkerResponse) {
  self.postMessage(message);
}

export {};
