import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/button';
import { DesktopOnlyNotice } from '../../components/desktop-only';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useUser } from '../../hooks/useUser';
import { api, ApiError, type ThemeTokens, type UserTheme } from '../../lib/api';
import { CSS_VAR_MAP, DEFAULT_TOKENS, FIELDS, GROUPS } from './config';
import { copyText, publicThemeUrl } from './helpers';
import { PreviewPane } from './PreviewPane';
import { ColorRow } from './previewParts';
import styles from './ThemeEditor.module.css';

export default function ThemeEditor() {
  const isMobile = useIsMobile();
  if (isMobile) {
    return (
      <DesktopOnlyNotice
        title="Theme editor is desktop only."
        body="The editor needs room for color controls and a live preview. You can still browse and apply themes on mobile, then edit palettes from a larger screen."
        primaryTo="/themes"
        primaryLabel="Browse themes"
        secondaryTo="/dashboard"
        secondaryLabel="Dashboard"
      />
    );
  }
  return <ThemeEditorDesktop />;
}

function ThemeEditorDesktop() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const editId = params.get('id');
  const { user, loading: userLoading } = useUser();

  const [name, setName] = useState('Untitled theme');
  const [tokens, setTokens] = useState<ThemeTokens>(DEFAULT_TOKENS);
  const [saving, setSaving] = useState(false);
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  useEffect(() => {
    if (!userLoading && !user) navigate('/login', { replace: true });
  }, [userLoading, user, navigate]);

  useEffect(() => { setCopied(false); }, [name, tokens]);

  // Load existing theme when editing.
  useEffect(() => {
    if (!editId || !user || loadedFor === editId) return;
    (async () => {
      try {
        const res = await api.myThemes();
        const found = res.themes.find((t: UserTheme) => t.id === editId);
        if (found) {
          setName(found.name);
          setTokens(found.tokens);
        }
        setLoadedFor(editId);
      } catch { /* ignore */ }
    })();
  }, [editId, user, loadedFor]);

  // Apply tokens live to <html> so the rest of the chrome (buttons, nav,
  // preview) reflects the edit in real time. Restore on unmount.
  useEffect(() => {
    const root = document.documentElement;
    const prev: Record<string, string> = {};
    for (const k of Object.keys(CSS_VAR_MAP) as (keyof ThemeTokens)[]) {
      const cssVar = CSS_VAR_MAP[k];
      prev[cssVar] = root.style.getPropertyValue(cssVar);
      root.style.setProperty(cssVar, tokens[k]);
    }
    return () => {
      for (const cssVar of Object.values(CSS_VAR_MAP)) {
        if (prev[cssVar]) root.style.setProperty(cssVar, prev[cssVar]!);
        else root.style.removeProperty(cssVar);
      }
    };
  }, [tokens]);

  const grouped = useMemo(
    () => GROUPS.map((g) => ({ ...g, fields: FIELDS.filter((f) => f.group === g.id) })),
    [],
  );

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await api.saveTheme({
        id: editId ?? undefined,
        name: name.trim() || 'Untitled theme',
        tokens,
      });
      navigate(`/themes/editor?id=${res.theme.id}`, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyLink = async () => {
    if (copying) return;
    if (!editId) {
      setCopied(false);
      setError('Please save this theme first.');
      return;
    }

    setCopying(true);
    setCopied(false);
    setError(null);
    try {
      const res = await api.saveTheme({
        id: editId,
        name: name.trim() || 'Untitled theme',
        tokens,
        isPublic: true,
      });
      await copyText(publicThemeUrl(res.theme.id));
      setCopied(true);
      navigate(`/themes/editor?id=${res.theme.id}`, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not copy link.');
    } finally {
      setCopying(false);
    }
  };

  if (userLoading || !user) {
    return <div className={styles.page}><div className={styles.loadingState}>Loading...</div></div>;
  }

  return (
    <div className={styles.page}>
      <header className={styles.nav}>
        <Link to="/" className={styles.brand}>
          <span className={styles.brandMark} aria-hidden />
          <span>TypeReal</span>
        </Link>
        <div className={styles.navMid}>
          <Link to="/themes" className={styles.backLink}>← All themes</Link>
        </div>
        <div className={styles.navActions}>
          {error && <span className={styles.errorMsg}>{error}</span>}
          {copied && <span className={styles.copyStatus}>link copied</span>}
          <Button
            type="button"
            onClick={handleCopyLink}
            disabled={copying || saving}
            loading={copying}
            className={!editId ? styles.mutedButton : undefined}
          >
            {copying ? 'Saving...' : copied ? 'Copied' : 'Copy link'}
          </Button>
          <Button variant="primary" onClick={handleSave} loading={saving}>
            {saving ? 'Saving...' : editId ? 'Save changes' : 'Create theme'}
          </Button>
        </div>
      </header>

      <div className={styles.split}>
        <aside className={styles.editor}>
          <div className={styles.row}>
            <label htmlFor="theme-name" className={styles.rowLabel}>Name</label>
            <input
              id="theme-name"
              type="text"
              className={styles.nameInput}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={64}
            />
          </div>

          {grouped.map((g) => (
            <section key={g.id} className={styles.group}>
              <h3 className={styles.groupTitle}>{g.title}</h3>
              {g.fields.map((f) => (
                <ColorRow
                  key={f.key}
                  label={f.label}
                  value={tokens[f.key]}
                  onChange={(v) => setTokens((prev) => ({ ...prev, [f.key]: v }))}
                />
              ))}
            </section>
          ))}
        </aside>

        <PreviewPane tokens={tokens} />
      </div>
    </div>
  );
}
