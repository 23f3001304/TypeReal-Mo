import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, type Variants } from 'framer-motion';
import { Button } from '../../components/button';
import { Panel } from '../../components/panel';
import { api, ApiError } from '../../lib/api';
import { recoverFromChunkLoadError } from '../../lib/chunkLoadRecovery';
import { useUser } from '../../hooks/useUser';
// Static import (not `await import(...)`) is critical: `signInWithPopup`
// must be called synchronously inside the user's click handler or Safari
// will treat the popup as programmatic and block it. Any microtask between
// the click and the popup-opening call is a risk. Auth.tsx is itself lazy-
// loaded (App.tsx -> lazy(() => import('./pages/auth/Auth'))), so Firebase
// ends up in the auth chunk and isn't paid for on other pages.
import {
  consumeGoogleRedirectResult,
  googleOAuthMode,
  isGoogleDirectOAuthConfigured,
  isPopupBlockedError,
  isPopupClosedError,
  prefersDirectGooglePopup,
  signInWithGoogleAndGetToken,
  signInWithGoogleDirectAndGetToken,
  signInWithGoogleRedirect,
} from '../../lib/firebase';
import styles from './Auth.module.css';

type Mode = 'login' | 'signup';

interface Props {
  mode: Mode;
}

// Staggered reveal - each child of the card slides up after the panel lands.
const containerVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.35,
      ease: [0.2, 0, 0, 1],
      when: 'beforeChildren',
      staggerChildren: 0.06,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, ease: [0.2, 0, 0, 1] },
  },
};

const navVariants: Variants = {
  hidden: { opacity: 0, y: -8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.2, 0, 0, 1] } },
};

const COPY: Record<Mode, { title: string; sub: string; primaryEmail: string; switchPrompt: string; switchLink: string; switchHref: string }> = {
  login: {
    title: 'Sign in to TypeReal',
    sub: 'Use your account, or get a one-time link by email.',
    primaryEmail: 'Send sign-in link',
    switchPrompt: 'New here?',
    switchLink: 'Create an account',
    switchHref: '/signup',
  },
  signup: {
    title: 'Create your account',
    sub: 'Pick a way in. No password to remember either way.',
    primaryEmail: 'Send sign-up link',
    switchPrompt: 'Already on TypeReal?',
    switchLink: 'Sign in',
    switchHref: '/login',
  },
};

export default function Auth({ mode }: Props) {
  const copy = COPY[mode];
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const { user, loading, refresh } = useUser();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  // Set to true the moment `signInWithPopup` resolves (success OR throws).
  // The focus-watcher below only intervenes if this is still false, so a
  // slow follow-up `api.firebaseAuth` call won't flash the button back.
  const popupSettledRef = useRef(false);

  useEffect(() => {
    if (!loading && user) {
      navigate(next ?? '/dashboard', { replace: true });
    }
  }, [loading, user, navigate, next]);

  // If we just came back from a `signInWithRedirect` round-trip (the popup
  // fallback below), Firebase has the credential stashed and we finish
  // sign-in here. Returns null on every normal page visit so this is a
  // cheap no-op outside the redirect flow.
  useEffect(() => {
    let cancelled = false;
    void consumeGoogleRedirectResult().then(async (idToken) => {
      if (cancelled || !idToken) return;
      setGoogleSubmitting(true);
      try {
        await api.firebaseAuth(idToken);
        await refresh({ force: true });
        navigate(next ?? '/dashboard', { replace: true });
      } catch (err) {
        setErrorMsg(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Google sign-in failed. Try again.',
        );
        setGoogleSubmitting(false);
      }
    });
    return () => { cancelled = true; };
    // Mount-only: the redirect result is one-shot; consuming it once per
    // page load is the entire contract.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cancel-propagation safety net. Firebase polls `popup.closed` on a slow
  // interval, so if the user closes the popup, our spinner can sit there
  // for a couple of seconds before Firebase throws. When the tab regains
  // focus while we're still mid-attempt, give Firebase ~1.5s of grace and
  // then bail out ourselves.
  useEffect(() => {
    if (!googleSubmitting) return;
    let timer: number | null = null;
    const armBail = () => {
      if (document.visibilityState !== 'visible') return;
      if (popupSettledRef.current) return;
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (popupSettledRef.current) return;
        setGoogleSubmitting(false);
      }, 1500);
    };
    window.addEventListener('focus', armBail);
    document.addEventListener('visibilitychange', armBail);
    return () => {
      window.removeEventListener('focus', armBail);
      document.removeEventListener('visibilitychange', armBail);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [googleSubmitting]);

  if (!loading && user) {
    return null;
  }

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await api.emailRequest(email, mode);
      // Navigate to the dedicated "check your inbox" page with the email +
      // mode preserved in the URL so it's bookmarkable + reload-safe.
      const q = new URLSearchParams({ email, mode });
      if (next) q.set('next', next);
      navigate(`/auth/check-email?${q.toString()}`);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Network error. Try again.',
      );
      setSubmitting(false);
    }
  };

  // CRITICAL: this handler must reach `signInWithPopup` without any awaits
  // in front of it. Safari treats a popup as user-initiated only when the
  // synchronous call chain from the click to `window.open` is unbroken; a
  // single `await` (even on a cached module) hands control back to the
  // event loop and the popup gets blocked.
  //
  //  - Firebase is statically imported above (no dynamic `import()`).
  //  - `handleGoogle` itself is intentionally NOT `async` so React doesn't
  //    schedule a microtask between the click and the call below.
  //  - All sync work runs first, then `signInWithGoogleAndGetToken()` is
  //    invoked; its own synchronous prefix opens the popup before its
  //    first internal `await`.
  const handleGoogle = (): void => {
    if (googleSubmitting) return;
    setGoogleSubmitting(true);
    popupSettledRef.current = false;
    setErrorMsg(null);

    // Dev-mode override: `VITE_GOOGLE_OAUTH_MODE=redirect` skips popups
    // entirely and exercises the full-page redirect flow. Useful for
    // verifying the redirect path without provoking a real popup block.
    if (googleOAuthMode() === 'redirect') {
      signInWithGoogleRedirect().catch((err: unknown) => {
        setErrorMsg(
          err instanceof Error ? err.message : 'Google sign-in failed. Try again.',
        );
        setGoogleSubmitting(false);
      });
      return;
    }

    // Two popup flavours, picked by browser (with env override):
    //  - direct (Safari / iOS, or `VITE_GOOGLE_OAUTH_MODE=direct`): open
    //    a popup directly to accounts.google.com. Popup target is Google
    //    itself, not Firebase's auth handler, so ITP and popup blockers
    //    don't treat it as the cross-origin postMessage pattern they kill.
    //  - firebase (everyone else, or `VITE_GOOGLE_OAUTH_MODE=firebase`):
    //    Firebase's signInWithPopup, which is fine for them.
    //
    // If the direct path is requested but no Google client ID is
    // configured, fall through to Firebase's popup. Either way, the catch
    // handler below promotes `auth/popup-blocked` to the redirect path as
    // the final safety net.
    const startSignIn =
      prefersDirectGooglePopup() && isGoogleDirectOAuthConfigured()
        ? signInWithGoogleDirectAndGetToken
        : signInWithGoogleAndGetToken;

    // DEBUG: leave these logs in until the direct-popup flow is verified
    // end-to-end on Safari + iOS. Remove the `[tr-auth]` block once stable.
    console.log('[tr-auth] starting sign-in', {
      mode: googleOAuthMode(),
      direct: prefersDirectGooglePopup() && isGoogleDirectOAuthConfigured(),
    });

    startSignIn()
      .then(async (idToken) => {
        console.log('[tr-auth] got firebase id token, length=', idToken?.length);
        popupSettledRef.current = true;

        console.log('[tr-auth] calling api.firebaseAuth ...');
        const authRes = await api.firebaseAuth(idToken);
        console.log('[tr-auth] api.firebaseAuth ok', authRes);

        console.log('[tr-auth] refreshing user ...');
        await refresh({ force: true });
        console.log('[tr-auth] refresh done; navigating');

        navigate(next ?? '/dashboard', { replace: true });
      })
      .catch((err: unknown) => {
        console.error('[tr-auth] sign-in failed', err);
        popupSettledRef.current = true;
        if (recoverFromChunkLoadError(err)) return;

        // "User changed their mind": clear the spinner and stay silent.
        if (isPopupClosedError(err)) {
          console.warn('[tr-auth] treated as user-cancel:', (err as { code?: string })?.code);
          setGoogleSubmitting(false);
          return;
        }
        // Popup blocked (Safari ITP, strict popup blockers, or the user
        // explicitly disabled popups for the site). Fall back to a full-
        // page OAuth redirect: we leave the tab, Google handles auth,
        // and the mount effect above picks the credential back up when
        // the user returns. Keep `googleSubmitting` true so the button
        // stays in its loading state right up until the navigation.
        if (isPopupBlockedError(err)) {
          signInWithGoogleRedirect().catch((redirectErr: unknown) => {
            setErrorMsg(
              redirectErr instanceof Error
                ? redirectErr.message
                : 'Google sign-in failed. Try again.',
            );
            setGoogleSubmitting(false);
          });
          return;
        }

        setErrorMsg(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Google sign-in failed. Try again.',
        );
        setGoogleSubmitting(false);
      });
  };

  return (
    <div className={styles.page}>
      <motion.header
        className={styles.nav}
        variants={navVariants}
        initial="hidden"
        animate="visible"
      >
        <Link to="/" className={styles.brand}>
          <span className={styles.brandMark} aria-hidden />
          <span>TypeReal</span>
        </Link>
        <Link to="/" className={styles.backLink}>← Back</Link>
      </motion.header>

      <main className={styles.main}>
        <motion.div
          className={styles.cardWrap}
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
          <Panel className={styles.card}>
            <motion.div className={styles.heading} variants={itemVariants}>
              <h1 className={styles.title}>{copy.title}</h1>
              <p className={styles.sub}>{copy.sub}</p>
            </motion.div>

            <motion.button
              variants={itemVariants}
              className={styles.googleButton}
              onClick={handleGoogle}
              type="button"
              disabled={googleSubmitting}
              data-loading={googleSubmitting ? 'true' : undefined}
              aria-busy={googleSubmitting || undefined}
            >
              <GoogleMark />
              {googleSubmitting ? 'Connecting...' : 'Continue with Google'}
            </motion.button>

            <motion.div className={styles.divider} variants={itemVariants}>
              <span className={styles.dividerLine} />
              <span className={styles.dividerLabel}>or</span>
              <span className={styles.dividerLine} />
            </motion.div>

            <motion.form
              className={styles.emailForm}
              onSubmit={handleEmailSubmit}
              variants={itemVariants}
            >
              <label htmlFor="email" className={styles.label}>Email</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={styles.input}
              />
              <Button
                variant="primary"
                type="submit"
                className={styles.submit}
                disabled={!email}
                loading={submitting}
              >
                {submitting ? 'Sending...' : copy.primaryEmail}
              </Button>
              {errorMsg && (
                <motion.p
                  className={styles.errorMsg}
                  role="alert"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  {errorMsg}
                </motion.p>
              )}
            </motion.form>

            <motion.div className={styles.foot} variants={itemVariants}>
              <span className={styles.footPrompt}>{copy.switchPrompt}</span>{' '}
              <Link to={withNext(copy.switchHref, next)} className={styles.footLink}>
                {copy.switchLink} →
              </Link>
            </motion.div>
          </Panel>

          <motion.div variants={itemVariants}>
            <Link to="/test" className={styles.guestLink}>
              Type without an account →
            </Link>
          </motion.div>
        </motion.div>
      </main>

      <footer className={styles.footnote}>
        By continuing you agree to TypeReal's{' '}
        <Link to="/terms">terms</Link> and{' '}
        <Link to="/privacy">privacy policy</Link>.
      </footer>
    </div>
  );
}

function safeNext(value: string | null) {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return null;
  return value;
}

function withNext(href: string, next: string | null) {
  return next ? `${href}?next=${encodeURIComponent(next)}` : href;
}

function GoogleMark() {
  // Minimal Google 'G' mark - no external dependency.
  return (
    <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden>
      <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.71H.957v2.332A8.997 8.997 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" />
      <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" />
    </svg>
  );
}
