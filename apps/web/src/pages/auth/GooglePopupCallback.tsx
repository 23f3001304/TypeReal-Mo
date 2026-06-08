/**
 * Landing page for the direct Google OAuth popup. Runs inside the popup
 * after Google redirects back to us with the ID token in the URL fragment.
 *
 *   accounts.google.com/o/oauth2/v2/auth
 *     -> /auth/google-popup-callback#id_token=...&state=...
 *
 * We parse the fragment, postMessage it to the opener (which is sitting in
 * `lib/googleOAuth.ts` waiting on `message`), then close the popup window.
 *
 * If for any reason there's no opener (the popup was opened from an
 * unexpected place, the opener got closed), we render a small "you can
 * close this" message so the user isn't stuck on a blank page.
 */

import { useEffect, useState } from 'react';
import { GOOGLE_OAUTH_CHANNEL } from '../../lib/googleOAuth';

const MESSAGE_SOURCE = 'tr:google-oauth';

export default function GooglePopupCallback() {
  const [orphaned, setOrphaned] = useState(false);

  useEffect(() => {
    const hash = window.location.hash.startsWith('#')
      ? window.location.hash.slice(1)
      : window.location.hash;
    const params = new URLSearchParams(hash);
    const idToken = params.get('id_token');
    const error = params.get('error');
    const state = params.get('state');

    console.log('[tr-auth] popup callback parsed', {
      hasIdToken: Boolean(idToken),
      hasError: Boolean(error),
      hasState: Boolean(state),
    });

    const payload = {
      source: MESSAGE_SOURCE,
      idToken: idToken ?? undefined,
      error: error ?? undefined,
      state: state ?? undefined,
    };

    let delivered = false;

    // Primary delivery: BroadcastChannel. Works regardless of whether COOP
    // on accounts.google.com severed `window.opener`. The opener subscribes
    // to the same channel name in `lib/googleOAuth.ts`.
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const channel = new BroadcastChannel(GOOGLE_OAUTH_CHANNEL);
        channel.postMessage(payload);
        // Give the message a microtask to flush before closing the channel.
        // Closing immediately is also fine in practice, but this is cheap.
        setTimeout(() => { try { channel.close(); } catch { /* ok */ } }, 0);
        delivered = true;
        console.log('[tr-auth] popup callback posted via BroadcastChannel');
      } catch (err) {
        console.warn('[tr-auth] BroadcastChannel post failed', err);
      }
    }

    // Fallback delivery: classic opener.postMessage. Only works when the
    // opener relationship survived; harmless to attempt either way.
    const opener = window.opener as Window | null;
    if (opener && !opener.closed) {
      try {
        opener.postMessage(payload, window.location.origin);
        delivered = true;
        console.log('[tr-auth] popup callback posted via opener.postMessage');
      } catch (err) {
        console.warn('[tr-auth] opener.postMessage failed', err);
      }
    }

    if (!delivered) {
      // Truly orphaned: no live channel, no live opener. Tell the user.
      console.warn('[tr-auth] popup callback could not deliver result');
      setOrphaned(true);
      return;
    }

    // BroadcastChannel delivery is non-blocking; closing here is safe
    // because the message is already queued for the opener.
    window.close();
  }, []);

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        background: 'var(--tr-color-bg)',
        color: 'var(--tr-color-fg-muted)',
        fontFamily: 'var(--tr-font-mono)',
        fontSize: 'var(--tr-text-sm)',
        padding: 'var(--tr-space-6)',
        textAlign: 'center',
      }}
    >
      {orphaned
        ? 'Sign-in complete. You can close this window.'
        : 'Signing you in...'}
    </div>
  );
}
