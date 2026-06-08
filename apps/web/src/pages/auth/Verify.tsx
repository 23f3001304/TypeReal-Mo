import { useEffect, useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import { Panel } from '../../components/panel';
import { api, ApiError, type PublicUser } from '../../lib/api';
import { useUser } from '../../hooks/useUser';
import styles from './Auth.module.css';

type State =
  | { kind: 'pending' }
  | { kind: 'ok'; user: PublicUser }
  | { kind: 'error'; message: string };

const verifyRequests = new Map<string, Promise<{ user: PublicUser }>>();

function verifyTokenOnce(token: string) {
  const existing = verifyRequests.get(token);
  if (existing) return existing;

  const request = api.emailVerify(token).catch((err) => {
    verifyRequests.delete(token);
    throw err;
  });
  verifyRequests.set(token, request);
  return request;
}

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.4,
      ease: [0.2, 0, 0, 1],
      when: 'beforeChildren',
      staggerChildren: 0.07,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.2, 0, 0, 1] } },
};

export default function Verify() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { refresh } = useUser();
  const token = params.get('token');
  const [state, setState] = useState<State>({ kind: 'pending' });

  useEffect(() => {
    if (!token) {
      setState({ kind: 'error', message: 'Missing token in URL.' });
      return;
    }
    let cancelled = false;
    verifyTokenOnce(token)
      .then(async (res) => {
        if (cancelled) return;
        setState({ kind: 'ok', user: res.user });
        await refresh({ force: true });
        if (cancelled) return;
        // Bounce to the dashboard so the user lands "inside" the app.
        setTimeout(() => {
          if (!cancelled) navigate('/dashboard', { replace: true });
        }, 1400);
      })
      .catch((err) => {
        if (cancelled) return;
        setState({
          kind: 'error',
          message:
            err instanceof ApiError ? err.message : 'Could not verify the link.',
        });
      });
    return () => {
      cancelled = true;
    };
  }, [token, navigate, refresh]);

  return (
    <div className={styles.page}>
      <motion.header
        className={styles.nav}
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.2, 0, 0, 1] }}
      >
        <Link to="/" className={styles.brand}>
          <span className={styles.brandMark} aria-hidden />
          <span>TypeReal</span>
        </Link>
      </motion.header>

      <main className={styles.main}>
        <motion.div
          className={styles.cardWrap}
          variants={cardVariants}
          initial="hidden"
          animate="visible"
        >
          <Panel className={styles.card}>
            <AnimatePresence mode="wait">
              {state.kind === 'pending' && (
                <motion.div
                  key="pending"
                  className={styles.verifyState}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <Spinner />
                  <motion.div className={styles.heading} variants={itemVariants}>
                    <h1 className={styles.title}>Signing you in...</h1>
                    <p className={styles.sub}>Verifying your link.</p>
                  </motion.div>
                </motion.div>
              )}

              {state.kind === 'ok' && (
                <motion.div
                  key="ok"
                  className={styles.verifyState}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3, ease: [0.2, 0, 0, 1] }}
                >
                  <CheckMark />
                  <div className={styles.heading}>
                    <h1 className={styles.title}>
                      You're in, {state.user.displayName}.
                    </h1>
                    <p className={styles.sub}>Taking you home now.</p>
                  </div>
                </motion.div>
              )}

              {state.kind === 'error' && (
                <motion.div
                  key="error"
                  className={styles.verifyState}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3, ease: [0.2, 0, 0, 1] }}
                >
                  <ErrorMark />
                  <div className={styles.heading}>
                    <h1 className={styles.title}>Link didn't work.</h1>
                    <p className={styles.sub}>{state.message}</p>
                  </div>
                  <div className={styles.foot}>
                    <Link to="/login" className={styles.footLink}>
                      Request a new one →
                    </Link>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </Panel>
        </motion.div>
      </main>
    </div>
  );
}

function Spinner() {
  return (
    <div className={styles.spinner} aria-hidden>
      <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
        <circle
          cx="20"
          cy="20"
          r="16"
          stroke="var(--tr-color-border)"
          strokeWidth="2.5"
        />
        <motion.circle
          cx="20"
          cy="20"
          r="16"
          stroke="var(--tr-color-accent)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray="100"
          initial={{ strokeDashoffset: 100, rotate: 0 }}
          animate={{ strokeDashoffset: [100, 30, 100], rotate: 360 }}
          transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
          style={{ transformOrigin: '20px 20px' }}
        />
      </svg>
    </div>
  );
}

function CheckMark() {
  return (
    <div className={styles.verifyIcon} aria-hidden>
      <svg width="44" height="44" viewBox="0 0 44 44" fill="none">
        <motion.circle
          cx="22"
          cy="22"
          r="20"
          stroke="var(--tr-color-success)"
          strokeWidth="2"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.5, ease: [0.2, 0, 0, 1] }}
        />
        <motion.path
          d="M13 22.5 L19.5 29 L31.5 16"
          stroke="var(--tr-color-success)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.35, delay: 0.3, ease: [0.2, 0, 0, 1] }}
        />
      </svg>
    </div>
  );
}

function ErrorMark() {
  return (
    <div className={styles.verifyIcon} aria-hidden>
      <svg width="44" height="44" viewBox="0 0 44 44" fill="none">
        <motion.circle
          cx="22"
          cy="22"
          r="20"
          stroke="var(--tr-color-error)"
          strokeWidth="2"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.5, ease: [0.2, 0, 0, 1] }}
        />
        <motion.path
          d="M16 16 L28 28 M28 16 L16 28"
          stroke="var(--tr-color-error)"
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.35, delay: 0.3, ease: [0.2, 0, 0, 1] }}
        />
      </svg>
    </div>
  );
}
