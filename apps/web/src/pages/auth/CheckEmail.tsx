import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion, type Variants } from 'framer-motion';
import { Panel } from '../../components/panel';
import { api, ApiError } from '../../lib/api';
import styles from './Auth.module.css';

const containerVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.4,
      ease: [0.2, 0, 0, 1],
      when: 'beforeChildren',
      staggerChildren: 0.08,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.2, 0, 0, 1] } },
};

const envelopeVariants: Variants = {
  hidden: { opacity: 0, scale: 0.85, rotate: -6 },
  visible: {
    opacity: 1,
    scale: 1,
    rotate: 0,
    transition: { duration: 0.6, ease: [0.34, 1.56, 0.64, 1] }, // soft snap
  },
};

export default function CheckEmail() {
  const [params] = useSearchParams();
  const email = params.get('email') ?? '';
  const mode = (params.get('mode') === 'signup' ? 'signup' : 'login') as
    | 'login'
    | 'signup';

  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resend = async () => {
    if (!email || resending) return;
    setResending(true);
    setError(null);
    try {
      await api.emailRequest(email, mode);
      setResent(true);
      setTimeout(() => setResent(false), 4000);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not resend.');
    } finally {
      setResending(false);
    }
  };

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
        <Link to={mode === 'signup' ? '/signup' : '/login'} className={styles.backLink}>
          ← Use a different email
        </Link>
      </motion.header>

      <main className={styles.main}>
        <motion.div
          className={styles.cardWrap}
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
          <motion.div className={styles.envelope} variants={envelopeVariants}>
            <EnvelopeMark />
          </motion.div>

          <Panel className={styles.card}>
            <motion.div className={styles.heading} variants={itemVariants}>
              <h1 className={styles.title}>Check your inbox.</h1>
              <p className={styles.sub}>
                {email ? (
                  <>
                    We sent a one-time sign-{mode === 'signup' ? 'up' : 'in'} link to{' '}
                    <strong className={styles.emailHighlight}>{email}</strong>.
                  </>
                ) : (
                  <>We sent a one-time link. Open it from your inbox.</>
                )}
              </p>
            </motion.div>

            <motion.ul className={styles.checklist} variants={itemVariants}>
              <li>
                <span className={styles.checkDot} aria-hidden /> Look in your inbox &amp; spam folders
              </li>
              <li>
                <span className={styles.checkDot} aria-hidden /> The link expires in 10&nbsp;minutes
              </li>
              <li>
                <span className={styles.checkDot} aria-hidden /> Single-use - opening it signs you in once
              </li>
            </motion.ul>

            <motion.div className={styles.resendRow} variants={itemVariants}>
              <button
                className={styles.resendButton}
                onClick={resend}
                disabled={resending || !email}
                data-loading={resending ? 'true' : undefined}
                aria-busy={resending || undefined}
              >
                {resending ? 'Sending...' : resent ? 'Sent. Check again.' : 'Resend link'}
              </button>
              {error && (
                <p className={styles.errorMsg} role="alert">{error}</p>
              )}
            </motion.div>

            <motion.div className={styles.foot} variants={itemVariants}>
              <span className={styles.footPrompt}>Got the wrong address?</span>{' '}
              <Link
                to={mode === 'signup' ? '/signup' : '/login'}
                className={styles.footLink}
              >
                Start over →
              </Link>
            </motion.div>
          </Panel>
        </motion.div>
      </main>

      <footer className={styles.footnote}>
        Didn't request this? You can safely ignore the email.
      </footer>
    </div>
  );
}

function EnvelopeMark() {
  // Stylised envelope with a typing caret peeking out - on-brand for the
  // product. SVG only, no external dep.
  return (
    <svg
      width="64"
      height="64"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden
      role="img"
    >
      {/* envelope body */}
      <rect
        x="6"
        y="14"
        width="52"
        height="36"
        rx="6"
        fill="var(--tr-color-surface-2)"
        stroke="var(--tr-color-border-strong)"
        strokeWidth="1.5"
      />
      {/* flap */}
      <path
        d="M6 18 L32 36 L58 18"
        stroke="var(--tr-color-border-strong)"
        strokeWidth="1.5"
        fill="none"
        strokeLinejoin="round"
      />
      {/* typing caret - accent, blinks */}
      <rect
        x="31"
        y="40"
        width="2.4"
        height="12"
        rx="1"
        fill="var(--tr-color-accent)"
      >
        <animate
          attributeName="opacity"
          values="1;0;1"
          dur="1s"
          repeatCount="indefinite"
          calcMode="discrete"
          keyTimes="0;0.5;1"
        />
      </rect>
    </svg>
  );
}
