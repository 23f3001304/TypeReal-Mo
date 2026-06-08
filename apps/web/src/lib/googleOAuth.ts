/**
 * Direct-to-Google OAuth popup. The popup target is `accounts.google.com`
 * itself, NOT Firebase's `auth.<your-domain>/__/auth/handler`. Browsers and
 * popup blockers treat a top-level navigation to a well-known OAuth provider
 * very differently from the cross-origin iframe + postMessage pattern that
 * Firebase's popup uses; the former is allowed, the latter is what Safari's
 * ITP and aggressive popup blockers actually target.
 *
 * Flow:
 *
 *   click ->  window.open(accounts.google.com/o/oauth2/v2/auth?response_type=id_token&...)
 *          -> user signs in inside the popup
 *          -> Google redirects the popup to /auth/google-popup-callback#id_token=...&state=...
 *          -> the callback page (see GooglePopupCallback.tsx) postMessages the
 *             id_token back to the opener and closes itself
 *          -> the Promise here resolves with the Google ID token
 *
 * The caller is expected to convert that Google ID token into a Firebase
 * credential via `signInWithCredential` so the rest of our auth flow stays
 * unchanged (same backend endpoint, same useUser refresh).
 */

const GOOGLE_AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const MESSAGE_SOURCE = 'tr:google-oauth';
/**
 * BroadcastChannel name shared between the opener (this file) and the popup
 * callback page. We can't rely on `window.opener` + `postMessage` because
 * Cross-Origin-Opener-Policy on accounts.google.com severs the opener
 * relationship the moment the popup hops there, and it does NOT come back
 * when the popup redirects to our same-origin callback. BroadcastChannel
 * works between any same-origin windows regardless of how they were opened.
 */
export const GOOGLE_OAUTH_CHANNEL = 'tr:google-oauth';

interface PopupMessage {
  source: typeof MESSAGE_SOURCE;
  idToken?: string;
  error?: string;
  state?: string;
}

function googleClientId(): string | null {
  const value = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
  return value && value.length > 0 ? value : null;
}

export function isGoogleDirectOAuthConfigured(): boolean {
  return Boolean(googleClientId());
}

function randomHex(byteCount: number): string {
  const buf = new Uint8Array(byteCount);
  crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
}

function buildAuthUrl(state: string, nonce: string, redirectUri: string): string {
  const clientId = googleClientId();
  if (!clientId) throw new Error('Google OAuth client ID is not configured.');

  const url = new URL(GOOGLE_AUTHORIZE_URL);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  // OpenID Connect implicit flow: Google returns a signed ID token JWT in
  // the URL fragment of the redirect. We hand that JWT to Firebase's
  // `signInWithCredential` which verifies it server-side.
  url.searchParams.set('response_type', 'id_token');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', state);
  url.searchParams.set('nonce', nonce);
  url.searchParams.set('prompt', 'select_account');
  return url.toString();
}

/**
 * Open the popup, wait for the callback page to postMessage the ID token,
 * resolve with it. Rejects with `auth/popup-blocked` when `window.open`
 * returns null, and `auth/popup-closed-by-user` when the popup is closed
 * without completing sign-in.
 */
export function signInWithGoogleDirectPopup(): Promise<string> {
  if (!isGoogleDirectOAuthConfigured()) {
    return Promise.reject(new Error('Google OAuth client ID is not configured.'));
  }

  const state = randomHex(16);
  const nonce = randomHex(16);
  const redirectUri = `${window.location.origin}/auth/google-popup-callback`;
  const authUrl = buildAuthUrl(state, nonce, redirectUri);

  // CRITICAL: `window.open` must be called synchronously in the click
  // handler's call chain. The caller must not `await` anything between the
  // user click and the call into this function.
  const popup = window.open(
    authUrl,
    'tr-google-oauth',
    'width=500,height=620,menubar=no,toolbar=no,location=no,status=no',
  );

  if (!popup) {
    return Promise.reject(
      Object.assign(new Error('Popup blocked.'), { code: 'auth/popup-blocked' }),
    );
  }

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    let focusGraceTimer: number | null = null;
    let absoluteTimeout: number | null = null;
    let channel: BroadcastChannel | null = null;

    const cleanup = () => {
      settled = true;
      window.removeEventListener('message', onMessage);
      window.removeEventListener('focus', onOpenerFocus);
      if (focusGraceTimer !== null) window.clearTimeout(focusGraceTimer);
      if (absoluteTimeout !== null) window.clearTimeout(absoluteTimeout);
      if (channel) {
        try { channel.close(); } catch { /* ignored */ }
        channel = null;
      }
    };

    // One handler, two delivery paths (BroadcastChannel + opener.postMessage).
    // Whichever arrives first wins; `settled` ensures the second is a no-op.
    const handleResult = (data: PopupMessage | undefined) => {
      if (settled) return;
      if (!data || data.source !== MESSAGE_SOURCE) return;
      if (data.state !== state) {
        // CSRF protection: a message with a state we didn't issue isn't ours.
        cleanup();
        try { popup.close(); } catch { /* may already be closed */ }
        reject(new Error('OAuth state mismatch.'));
        return;
      }

      cleanup();
      try { popup.close(); } catch { /* may already be closed */ }

      if (data.error) {
        const code =
          data.error === 'access_denied'
            ? 'auth/popup-closed-by-user'
            : 'auth/internal-error';
        reject(Object.assign(new Error(data.error), { code }));
        return;
      }
      if (!data.idToken) {
        reject(new Error('Google did not return an ID token.'));
        return;
      }
      resolve(data.idToken);
    };

    // Primary delivery: BroadcastChannel. Works regardless of whether COOP
    // severed the opener relationship.
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(GOOGLE_OAUTH_CHANNEL);
        channel.onmessage = (event) =>
          handleResult(event.data as PopupMessage | undefined);
      } catch {
        // BroadcastChannel construction can throw in obscure sandboxed
        // contexts; fall through to the postMessage fallback below.
        channel = null;
      }
    }

    // Fallback delivery: window message from the popup. Only fires when COOP
    // did NOT sever the opener (most browsers without a Google cross-origin
    // hop). Kept as belt-and-suspenders so the flow still works in those.
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      handleResult(event.data as PopupMessage | undefined);
    };

    // Why not `setInterval(() => popup.closed)`: accounts.google.com sets
    // Cross-Origin-Opener-Policy headers, and Chrome (correctly) treats the
    // cross-origin popup as "logically closed" from the opener's
    // perspective - `popup.closed` returns `true` even while the popup is
    // wide open and the user is signing in. Polling that flag race-cancels
    // every sign-in.
    //
    // Instead, watch the opener's `focus` event. The opener regains focus
    // when the popup closes (success OR cancel), and that signal isn't
    // affected by COOP. After focus returns, wait a short grace period for
    // the success postMessage to land; if nothing arrives, treat as cancel.
    const onOpenerFocus = () => {
      if (settled) return;
      if (focusGraceTimer !== null) window.clearTimeout(focusGraceTimer);
      focusGraceTimer = window.setTimeout(() => {
        if (settled) return;
        cleanup();
        reject(
          Object.assign(new Error('Popup closed by user.'), {
            code: 'auth/popup-closed-by-user',
          }),
        );
      }, 1500);
    };

    // Hard ceiling: if the user opens the popup, walks away, and never
    // closes it or comes back, we'd hang forever. Five minutes is plenty
    // for an OAuth sign-in; reject as a timeout after that.
    absoluteTimeout = window.setTimeout(() => {
      if (settled) return;
      cleanup();
      try { popup.close(); } catch { /* may already be closed */ }
      reject(
        Object.assign(new Error('Sign-in timed out.'), {
          code: 'auth/popup-closed-by-user',
        }),
      );
    }, 5 * 60 * 1000);

    window.addEventListener('message', onMessage);
    window.addEventListener('focus', onOpenerFocus);
  });
}
