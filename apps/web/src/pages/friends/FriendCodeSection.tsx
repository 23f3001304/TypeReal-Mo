import { useState } from 'react';
import { motion } from 'framer-motion';
import { api, ApiError, type Me } from '../../lib/api';
import { formatCode, sectionVariants } from './helpers';
import styles from './Friends.module.css';

interface Props {
  me: Me | null;
  inviteUrl: string;
  sectionNum: string;
  onMeUpdate: (updater: (prev: Me | null) => Me | null) => void;
  onError: (msg: string | null) => void;
}

export function FriendCodeSection({ me, inviteUrl, sectionNum, onMeUpdate, onError }: Props) {
  const [copied, setCopied] = useState(false);
  const [regenBusy, setRegenBusy] = useState(false);

  const flashCopied = () => {
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const handleCopyCode = async () => {
    if (!me) return;
    try { await navigator.clipboard.writeText(me.friendCode); flashCopied(); }
    catch { /* clipboard blocked */ }
  };

  const handleCopyLink = async () => {
    if (!inviteUrl) return;
    try { await navigator.clipboard.writeText(inviteUrl); flashCopied(); }
    catch { /* clipboard blocked */ }
  };

  const handleRegen = async () => {
    if (regenBusy) return;
    if (!confirm('Generate a new friend code? The old one will stop working.')) return;
    setRegenBusy(true);
    try {
      const res = await api.regenerateFriendCode();
      onMeUpdate((prev) => (prev ? { ...prev, friendCode: res.friendCode } : prev));
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Could not regenerate code.');
    } finally {
      setRegenBusy(false);
    }
  };

  return (
    <motion.section
      className={styles.section}
      initial="hidden"
      animate="visible"
      variants={sectionVariants}
    >
      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>
          <span className={styles.sectionNum}>{sectionNum}</span>
          <span>Your friend code</span>
        </h2>
        {copied && <span className={styles.copyStatus}>Copied</span>}
      </div>
      <div className={styles.codeCard}>
        <div className={styles.codeBlock}>
          <span className={styles.codeLabel}>Eight characters, share with anyone</span>
          <span className={styles.codeValue}>{me ? formatCode(me.friendCode) : '· · · ·'}</span>
        </div>
        <div className={styles.codeActions}>
          <button type="button" className={styles.button} onClick={handleCopyCode} disabled={!me}>Copy code</button>
          <button type="button" className={styles.button} onClick={handleCopyLink} disabled={!inviteUrl}>Copy link</button>
          <button
            type="button"
            className={`${styles.button} ${styles.buttonGhost}`}
            onClick={handleRegen}
            disabled={regenBusy}
            data-loading={regenBusy ? 'true' : undefined}
            aria-busy={regenBusy || undefined}
          >
            {regenBusy ? 'Regenerating…' : 'Regenerate'}
          </button>
        </div>
      </div>
    </motion.section>
  );
}
