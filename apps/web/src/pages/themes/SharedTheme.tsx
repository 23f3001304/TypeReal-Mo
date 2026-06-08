import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/button';
import { Panel } from '../../components/panel';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useUser } from '../../hooks/useUser';
import { api, ApiError, type ThemeTokens, type UserTheme } from '../../lib/api';
import { TOKEN_VARS } from '../../lib/theme';
import styles from './SharedTheme.module.css';

export default function SharedTheme() {
  const { themeId = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading: userLoading } = useUser();
  const isMobile = useIsMobile();
  const [theme, setTheme] = useState<UserTheme | null>(null);
  const [importName, setImportName] = useState('');
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userLoading && !user) {
      navigate(`/login?next=${encodeURIComponent(`${location.pathname}${location.search}`)}`, {
        replace: true,
      });
    }
  }, [userLoading, user, navigate, location.pathname, location.search]);

  useEffect(() => {
    if (!themeId || userLoading || !user) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    (async () => {
      try {
        const res = await api.publicTheme(themeId);
        if (!cancelled) {
          setTheme(res.theme);
          setImportName(res.theme.name);
        }
      } catch (err) {
        if (!cancelled) {
          setTheme(null);
          setError(
            err instanceof ApiError && err.status === 404
              ? 'This theme does not exist.'
              : err instanceof ApiError
                ? err.message
                : 'Theme link unavailable.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [themeId, userLoading, user]);

  const scopedVars = useMemo(
    () => (theme ? themeVars(theme.tokens) : undefined),
    [theme],
  );
  const displayName = theme ? (importName.trim() || theme.name) : '';

  const handleAddTheme = async () => {
    if (!theme || importing || userLoading) return;
    const name = importName.trim();
    if (!name) {
      setError('Pick a name for this theme.');
      return;
    }

    setImporting(true);
    setError(null);
    try {
      const res = await api.importTheme(theme.id, name);
      navigate(isMobile ? '/themes' : `/themes/editor?id=${res.theme.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setTheme(null);
        setError('This theme does not exist.');
      } else {
        setError(err instanceof ApiError ? err.message : 'Could not add theme.');
      }
      setImporting(false);
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.nav}>
        <Link to="/" className={styles.brand}>
          <span className={styles.brandMark} aria-hidden />
          <span>TypeReal</span>
        </Link>
      </header>

      <main className={styles.main}>
        {loading ? (
          <div className={styles.loadingState}>Loading...</div>
        ) : theme ? (
          <section className={styles.themeScope} style={scopedVars}>
            <Panel className={styles.previewPanel}>
              <div className={styles.previewMeta}>
                <span>shared theme</span>
                <span>{new Date(theme.updatedAt).toLocaleDateString()}</span>
              </div>

              <div className={styles.swatches}>
                {swatchesFromTokens(theme.tokens).map((color, index) => (
                  <span key={`${color}-${index}`} className={styles.swatch} style={{ background: color }} />
                ))}
              </div>

              <h1 className={styles.title}>{displayName}</h1>

              <div className={styles.nameRow}>
                <label htmlFor="shared-theme-name" className={styles.nameLabel}>name</label>
                <input
                  id="shared-theme-name"
                  type="text"
                  className={styles.nameInput}
                  value={importName}
                  onChange={(e) => setImportName(e.target.value)}
                  maxLength={64}
                />
              </div>

              <div className={styles.previewPassage}>
                <span className={styles.previewFg}>The quick brown fox </span>
                <span className={styles.previewDim}>jumps over the lazy dog while </span>
                <span className={styles.previewError}>typing</span>
                <span className={styles.previewDim}> at full speed.</span>
              </div>

              <div className={styles.actions}>
                <Button variant="primary" onClick={handleAddTheme} disabled={userLoading} loading={importing}>
                  {importing ? 'Adding...' : user ? 'Add theme' : 'Sign in to add'}
                </Button>
                <Button type="button" onClick={() => navigate('/dashboard')}>
                  Back to dashboard
                </Button>
              </div>
            </Panel>
          </section>
        ) : (
          <Panel className={styles.emptyPanel}>
            <h1 className={styles.emptyTitle}>Theme does not exist</h1>
            <p className={styles.emptyText}>{error ?? 'This theme may have been deleted or made private.'}</p>
            <Button type="button" onClick={() => navigate('/dashboard')}>
              Back to dashboard
            </Button>
          </Panel>
        )}

        {error && theme && <div className={styles.errorMsg}>{error}</div>}
      </main>
    </div>
  );
}

function themeVars(tokens: ThemeTokens) {
  const style = {} as CSSProperties & Record<string, string>;
  for (const key of Object.keys(TOKEN_VARS) as (keyof ThemeTokens)[]) {
    style[TOKEN_VARS[key]] = tokens[key];
  }
  return style;
}

function swatchesFromTokens(tokens: ThemeTokens): [string, string, string, string] {
  return [tokens.bg, tokens.surface, tokens.fg, tokens.accent];
}
