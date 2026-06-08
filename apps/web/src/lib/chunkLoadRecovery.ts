const RELOAD_KEY = 'typereal:chunk-reload-attempted';

export function installChunkLoadRecovery() {
  if (typeof window === 'undefined') return;

  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    reloadForFreshAssets();
  });

  window.addEventListener('unhandledrejection', (event) => {
    if (recoverFromChunkLoadError(event.reason)) {
      event.preventDefault();
    }
  });

  window.addEventListener('error', (event) => {
    if (isChunkLoadError(event.error ?? event.message)) {
      event.preventDefault();
      reloadForFreshAssets();
    }
  });

  window.addEventListener('load', () => {
    window.setTimeout(() => {
      window.sessionStorage.removeItem(RELOAD_KEY);
    }, 5000);
  });
}

export function recoverFromChunkLoadError(error: unknown) {
  if (!isChunkLoadError(error)) return false;
  reloadForFreshAssets();
  return true;
}

function reloadForFreshAssets() {
  if (window.sessionStorage.getItem(RELOAD_KEY)) return;
  window.sessionStorage.setItem(RELOAD_KEY, '1');
  window.location.reload();
}

function isChunkLoadError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return [
    'dynamically imported module',
    'Failed to fetch dynamically imported module',
    'Importing a module script failed',
    'error loading dynamically imported module',
    '/assets/',
  ].some((part) => message.includes(part));
}
