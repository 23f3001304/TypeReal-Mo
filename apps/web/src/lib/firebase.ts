import { initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  type Auth,
} from 'firebase/auth';
import { signInWithGoogleDirectPopup } from './googleOAuth';

const TYPE_REAL_FIREBASE_CONFIG: FirebaseOptions = {
  apiKey: 'AIzaSyDC0_cEUx9vYju5SyqutOf-8x5e9qkBxRY',
  authDomain: 'auth.typereal.coehemang.dev',
  projectId: 'typereal-86de1',
  appId: '1:185615659305:web:4a53a1da6a613435f04738',
};

const envConfig: FirebaseOptions = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

function hasFirebaseConfig(config: FirebaseOptions) {
  return Boolean(config.apiKey && config.authDomain && config.projectId && config.appId);
}

function defaultFirebaseConfig() {
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('typereal.coehemang.dev')) {
    return TYPE_REAL_FIREBASE_CONFIG;
  }
  return envConfig;
}

const firebaseConfig = hasFirebaseConfig(envConfig) ? envConfig : defaultFirebaseConfig();

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.authDomain &&
  firebaseConfig.projectId &&
  firebaseConfig.appId,
);

let auth: Auth | null = null;

function getFirebaseAuth() {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase is not configured yet.');
  }
  if (auth) return auth;

  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  return auth;
}

function googleProvider() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

export async function signInWithGoogleAndGetToken() {
  const credential = await signInWithPopup(getFirebaseAuth(), googleProvider());
  return credential.user.getIdToken();
}

/**
 * Full-page OAuth redirect fallback for environments where the popup is
 * blocked (most often Safari with strict tracking protection, or a user
 * who blocked popups for this site). Navigates the whole tab to Google's
 * consent screen; the caller must run `consumeGoogleRedirectResult` on
 * mount so we can finish sign-in on the return.
 *
 * Returns a never-resolving Promise in practice because the page unloads
 * during the redirect.
 */
export function signInWithGoogleRedirect(): Promise<void> {
  return signInWithRedirect(getFirebaseAuth(), googleProvider());
}

/**
 * Called on the auth page mount. If the user just came back from a
 * `signInWithGoogleRedirect`, this returns the Google ID token so the
 * caller can hand it to our backend exactly like the popup flow.
 * Returns null when there's no pending redirect (i.e. normal page visit).
 */
export async function consumeGoogleRedirectResult(): Promise<string | null> {
  if (!isFirebaseConfigured) return null;
  try {
    const result = await getRedirectResult(getFirebaseAuth());
    if (!result) return null;
    return result.user.getIdToken();
  } catch {
    return null;
  }
}

/**
 * Firebase popup error codes that mean "the user changed their mind", not
 * "something is broken". Surfacing these as errors is bad UX; the caller
 * should just clear the loading state and stay silent.
 */
const POPUP_CLOSED_CODES = new Set([
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/user-cancelled',
]);

export function isPopupClosedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  return typeof code === 'string' && POPUP_CLOSED_CODES.has(code);
}

/** Safari's strict popup blocker fires this when the user gesture is broken. */
export function isPopupBlockedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  return (err as { code?: unknown }).code === 'auth/popup-blocked';
}

/**
 * Resolved Google sign-in path. The runtime decision in `Auth.tsx` reads
 * this and dispatches accordingly.
 *
 *  - 'auto' (default): pick by browser. Safari / iOS use direct, everyone
 *    else uses Firebase's popup. This is the production behaviour.
 *  - 'direct': always use the direct popup to accounts.google.com.
 *    Useful for verifying the direct path on a non-Safari dev browser.
 *  - 'firebase': always use Firebase's signInWithPopup.
 *    Useful for testing the Firebase path on Safari to compare behaviour.
 *  - 'redirect': skip popups entirely; go straight to signInWithRedirect.
 *    Useful for exercising the redirect flow without having to provoke a
 *    real popup block.
 *
 * Controlled by the `VITE_GOOGLE_OAUTH_MODE` env var. Anything not in the
 * set above is treated as 'auto'.
 */
export type GoogleOAuthMode = 'auto' | 'direct' | 'firebase' | 'redirect';

export function googleOAuthMode(): GoogleOAuthMode {
  const raw = (import.meta.env.VITE_GOOGLE_OAUTH_MODE as string | undefined)
    ?.trim()
    .toLowerCase();
  if (raw === 'direct' || raw === 'firebase' || raw === 'redirect') return raw;
  return 'auto';
}

/**
 * Browsers where Firebase's popup OAuth is unreliable enough that we should
 * use a direct-to-Google OAuth popup instead. Currently: desktop Safari on
 * macOS and any browser on iOS / iPadOS (all WebKit underneath). Other
 * browsers handle Firebase's popup fine and there's no reason to spend the
 * GCP-configured Google client on them.
 *
 * Honors the `VITE_GOOGLE_OAUTH_MODE` override so dev can force either path
 * without spoofing the user agent.
 */
export function prefersDirectGooglePopup(): boolean {
  const mode = googleOAuthMode();
  if (mode === 'direct') return true;
  if (mode === 'firebase' || mode === 'redirect') return false;

  // 'auto': fall through to UA detection.
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;

  if (/iPhone|iPad|iPod/.test(ua)) return true;

  const isMac = /Macintosh/.test(ua);
  const looksLikeSafari =
    /Safari/.test(ua) &&
    !/Chrome|Chromium|CriOS|FxiOS|Edg|EdgiOS|OPR|OPiOS/.test(ua);
  return isMac && looksLikeSafari;
}

export { isGoogleDirectOAuthConfigured } from './googleOAuth';

/**
 * Sign in via a direct popup to `accounts.google.com` (no Firebase auth-
 * handler middleman). Used on Safari / iOS where Firebase's popup is
 * frequently blocked by ITP and popup blockers.
 *
 * The popup returns a Google ID token; we convert it to a Firebase user
 * via `signInWithCredential` so the rest of our flow (api.firebaseAuth,
 * useUser refresh, navigate) stays identical to the Firebase-popup path.
 *
 * CRITICAL: like `signInWithGoogleAndGetToken`, the caller must invoke this
 * synchronously inside the click handler. `signInWithGoogleDirectPopup`
 * calls `window.open` synchronously; no awaits can run before this call.
 */
export async function signInWithGoogleDirectAndGetToken(): Promise<string> {
  console.log('[tr-auth] opening direct google popup ...');
  const googleIdToken = await signInWithGoogleDirectPopup();
  console.log('[tr-auth] got google id token, length=', googleIdToken?.length);

  const credential = GoogleAuthProvider.credential(googleIdToken);
  console.log('[tr-auth] exchanging via signInWithCredential ...');
  const userCredential = await signInWithCredential(getFirebaseAuth(), credential);
  console.log('[tr-auth] firebase user uid=', userCredential.user.uid);

  return userCredential.user.getIdToken();
}

