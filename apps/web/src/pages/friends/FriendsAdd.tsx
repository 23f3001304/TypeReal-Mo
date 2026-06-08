import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useUser } from '../../hooks/useUser';
import { api, ApiError } from '../../lib/api';
import styles from './Friends.module.css';

const STASH_KEY = 'tr:pending-friend-code';

export default function FriendsAdd() {
  const { code = '' } = useParams<{ code: string }>();
  const cleaned = code.trim().toUpperCase();
  const navigate = useNavigate();
  const { user, loading: userLoading } = useUser();

  const [state, setState] = useState<'pending' | 'sending' | 'sent' | 'accepted' | 'error'>('pending');
  const [error, setError] = useState<string | null>(null);
  const tried = useRef(false);

  // If the user isn't signed in yet, stash the code and route to login.
  // After login the listener below will pick it back up automatically.
  useEffect(() => {
    if (userLoading) return;
    if (!user) {
      if (cleaned) window.sessionStorage.setItem(STASH_KEY, cleaned);
      navigate('/login', { replace: true });
    }
  }, [userLoading, user, cleaned, navigate]);

  useEffect(() => {
    if (userLoading || !user || !cleaned || tried.current) return;
    tried.current = true;
    setState('sending');
    api.sendFriendRequest(cleaned)
      .then((res) => {
        setState(res.accepted ? 'accepted' : 'sent');
        window.sessionStorage.removeItem(STASH_KEY);
      })
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : 'Could not send the request.');
        setState('error');
      });
  }, [userLoading, user, cleaned]);

  return (
    <div className={styles.page}>
      <motion.section
        className={styles.heading}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.2, 0, 0, 1] }}
      >
        <span className={styles.eyebrow}>Add a friend</span>
        <h1 className={styles.title}>
          {state === 'sending' && 'Sending your request…'}
          {state === 'sent'    && 'Request sent.'}
          {state === 'accepted' && 'You are now friends.'}
          {state === 'error'   && 'That did not work.'}
          {state === 'pending' && 'Hold on…'}
        </h1>
        <p className={styles.sub}>
          {state === 'sending' && `Asking to friend ${cleaned}. One moment.`}
          {state === 'sent'    && `We told ${cleaned} you want to be friends. They have to accept on their side.`}
          {state === 'accepted' && `${cleaned} had a request waiting for you, so this counted as accepting it.`}
          {state === 'error'   && (error ?? 'Something went wrong reaching the API.')}
          {state === 'pending' && 'Checking the link.'}
        </p>
      </motion.section>

      <div className={styles.codeActions} style={{ padding: '0 var(--tr-space-6)' }}>
        <Link to="/friends" className={`${styles.button} ${styles.buttonPrimary}`}>Open friends</Link>
        <Link to="/dashboard" className={styles.button}>Back to dashboard</Link>
      </div>
    </div>
  );
}

/**
 * Helper for the login flow: read any stashed friend code and consume it.
 * Returns the code (if any) and clears the stash.
 */
export function consumeStashedFriendCode() {
  if (typeof window === 'undefined') return null;
  const code = window.sessionStorage.getItem(STASH_KEY);
  if (!code) return null;
  window.sessionStorage.removeItem(STASH_KEY);
  return code;
}
