import { useState } from 'react';
import { motion } from 'framer-motion';
import { api, ApiError } from '../../lib/api';
import { sectionVariants } from './helpers';
import styles from './Friends.module.css';

interface Props {
  sectionNum: string;
  onAfterAction: () => Promise<void>;
}

export function AddFriendForm({ sectionNum, onAfterAction }: Props) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const clean = code.trim().toUpperCase();
    if (!clean) {
      setError('Enter a friend code.');
      return;
    }
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const res = await api.sendFriendRequest(clean);
      setCode('');
      setNote(res.accepted ? 'You are now friends.' : 'Request sent.');
      await onAfterAction();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send the request.');
    } finally {
      setBusy(false);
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
          <span>Add a friend</span>
        </h2>
      </div>
      <form className={styles.addForm} onSubmit={submit}>
        <input
          className={styles.input}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="Friend code (e.g. A8K-Q3M2)"
          spellCheck={false}
          autoComplete="off"
          maxLength={16}
        />
        <button
          type="submit"
          className={`${styles.button} ${styles.buttonPrimary}`}
          disabled={busy}
          data-loading={busy ? 'true' : undefined}
          aria-busy={busy || undefined}
        >
          {busy ? 'Sending…' : 'Send request'}
        </button>
        {error && <span className={styles.formError}>{error}</span>}
        {note && !error && <span className={styles.formHint}>{note}</span>}
        {!error && !note && (
          <span className={styles.formHint}>
            Or paste the friend's invite link in your browser bar. They get a notification; you wait for them to accept.
          </span>
        )}
      </form>
    </motion.section>
  );
}
