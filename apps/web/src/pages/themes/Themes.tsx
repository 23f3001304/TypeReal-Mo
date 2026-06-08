import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, type Variants } from 'framer-motion';
import { AppNav } from '../../components/app-nav';
import { Button } from '../../components/button';
import { ThemeWidget } from '../../components/theme-widget';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useUser } from '../../hooks/useUser';
import { api, ApiError, type BuiltInTheme, type UserTheme } from '../../lib/api';
import styles from './Themes.module.css';

const containerVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1, y: 0,
    transition: {
      duration: 0.35, ease: [0.2, 0, 0, 1],
      when: 'beforeChildren', staggerChildren: 0.04,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.2, 0, 0, 1] } },
};

export default function Themes() {
  const navigate = useNavigate();
  const { user, loading: userLoading } = useUser();
  const isMobile = useIsMobile();
  const [builtIn, setBuiltIn] = useState<BuiltInTheme[]>([]);
  const [mine, setMine] = useState<UserTheme[]>([]);
  const [loading, setLoading] = useState(true);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!userLoading && !user) navigate('/login', { replace: true });
  }, [userLoading, user, navigate]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const [b, m] = await Promise.all([api.builtInThemes(), api.myThemes()]);
        if (cancelled) return;
        setBuiltIn(b.themes);
        setMine(m.themes);
      } catch {
        // ignore - empty arrays
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [user]);

  const handleDelete = async (id: string) => {
    if (deletingId) return;
    if (!confirm('Delete this theme?')) return;
    setDeletingId(id);
    try {
      await api.deleteTheme(id);
      setMine((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      alert(err instanceof ApiError ? err.message : 'Delete failed.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleShare = async (theme: UserTheme) => {
    if (sharingId) return;
    setSharingId(theme.id);
    setCopiedId(null);
    try {
      const res = await api.saveTheme({
        id: theme.id,
        name: theme.name,
        tokens: theme.tokens,
        isPublic: true,
      });
      await copyText(publicThemeUrl(res.theme.id));
      setMine((prev) => prev.map((t) => (t.id === res.theme.id ? res.theme : t)));
      setCopiedId(res.theme.id);
    } catch (err) {
      alert(err instanceof ApiError ? err.message : 'Could not copy link.');
    } finally {
      setSharingId(null);
    }
  };

  if (userLoading || !user) {
    return <div className={styles.page}><div className={styles.loadingState}>Loading...</div></div>;
  }

  return (
    <div className={styles.page}>
      <AppNav current="themes" />

      <motion.section
        className={styles.heading}
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        <motion.div className={styles.eyebrow} variants={itemVariants}>themes</motion.div>
        <motion.h1 className={styles.title} variants={itemVariants}>
          A palette for every mood.
        </motion.h1>
        <motion.p className={styles.sub} variants={itemVariants}>
          The six built-ins plus anything you've made.
          {isMobile ? ' Palette editing is desktop only.' : ' Editor is one click away.'}
        </motion.p>
        <motion.div variants={itemVariants}>
          <Button
            variant="primary"
            onClick={() => navigate('/themes/editor')}
            disabled={isMobile}
            title={isMobile ? 'Theme editing is desktop only' : undefined}
          >
            {isMobile ? 'Editor desktop only' : '+ New theme'}
          </Button>
        </motion.div>
      </motion.section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Your themes</h2>
        {loading ? (
          <div className={styles.loadingState}>Loading...</div>
        ) : mine.length === 0 ? (
          <div className={styles.emptyHint}>
            {isMobile ? (
              <>None yet. Build one from a desktop or laptop.</>
            ) : (
              <>None yet. Build one with <Link to="/themes/editor" className={styles.inlineLink}>the editor →</Link></>
            )}
          </div>
        ) : (
          <div className={styles.grid}>
            {mine.map((t) => (
              <ThemeCard
                key={t.id}
                name={t.name}
                tag={t.isPublic ? 'public' : 'private'}
                swatches={swatchesFromTokens(t)}
                onEdit={() => navigate(`/themes/editor?id=${t.id}`)}
                editDisabled={isMobile}
                onShare={() => handleShare(t)}
                shareLabel={sharingId === t.id ? 'Sharing...' : copiedId === t.id ? 'Copied' : 'Share'}
                shareBusy={sharingId === t.id}
                onDelete={() => handleDelete(t.id)}
                deleteBusy={deletingId === t.id}
              />
            ))}
          </div>
        )}
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Built-in</h2>
        <div className={styles.grid}>
          {builtIn.map((t) => (
            <ThemeCard
              key={t.id}
              name={t.name}
              tag={t.tag}
              swatches={[t.tokens.bg, t.tokens.surface, t.tokens.fg, t.tokens.accent]}
            />
          ))}
        </div>
      </section>

      <ThemeWidget position="bottom-right" isLoggedIn />
    </div>
  );
}

function swatchesFromTokens(t: UserTheme): [string, string, string, string] {
  return [t.tokens.bg, t.tokens.surface, t.tokens.fg, t.tokens.accent];
}

interface ThemeCardProps {
  name: string;
  tag: string;
  swatches: [string, string, string, string];
  onEdit?: () => void;
  editDisabled?: boolean;
  onShare?: () => void;
  shareLabel?: string;
  shareBusy?: boolean;
  onDelete?: () => void;
  deleteBusy?: boolean;
}

function ThemeCard({
  name,
  tag,
  swatches,
  onEdit,
  editDisabled = false,
  onShare,
  shareLabel = 'Share',
  shareBusy = false,
  onDelete,
  deleteBusy = false,
}: ThemeCardProps) {
  return (
    <div className={styles.card}>
      <div className={styles.swatches}>
        {swatches.map((c, i) => (
          <span key={i} className={styles.swatch} style={{ background: c }} />
        ))}
      </div>
      <div className={styles.cardHead}>
        <span className={styles.cardName}>{name}</span>
        <span className={styles.cardTag}>{tag}</span>
      </div>
      {(onEdit || onShare || onDelete) && (
        <div className={styles.cardActions}>
          {onEdit && (
            <button
              className={styles.actionBtn}
              onClick={onEdit}
              disabled={editDisabled}
              title={editDisabled ? 'Theme editing is desktop only' : undefined}
            >
              {editDisabled ? 'Desktop only' : 'Edit'}
            </button>
          )}
          {onShare && (
            <button
              className={styles.actionBtn}
              onClick={onShare}
              disabled={shareBusy || deleteBusy}
              data-loading={shareBusy ? 'true' : undefined}
              aria-busy={shareBusy || undefined}
            >
              {shareLabel}
            </button>
          )}
          {onDelete && (
            <button
              className={`${styles.actionBtn} ${styles.actionDanger}`}
              onClick={onDelete}
              disabled={shareBusy || deleteBusy}
              data-loading={deleteBusy ? 'true' : undefined}
              aria-busy={deleteBusy || undefined}
            >
              {deleteBusy ? 'Deleting...' : 'Delete'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function publicThemeUrl(id: string) {
  if (typeof window === 'undefined') return `/themes/shared/${id}`;
  return new URL(`/themes/shared/${id}`, window.location.origin).toString();
}

async function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fall through to the selection fallback below.
    }
  }

  const input = document.createElement('textarea');
  input.value = text;
  input.setAttribute('readonly', '');
  input.style.position = 'fixed';
  input.style.opacity = '0';
  document.body.appendChild(input);
  input.select();
  document.execCommand('copy');
  document.body.removeChild(input);
}
