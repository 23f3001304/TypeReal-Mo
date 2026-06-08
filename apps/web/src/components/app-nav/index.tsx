import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { useUser } from '../../hooks/useUser';
import type { PublicUser } from '../../lib/api';
import { NotificationBell } from '../notification-bell';
import styles from './styles.module.css';

/**
 * The signed-in app's primary navigation. Identical on every page except
 * /test (which runs its own minimalist nav so the user has nothing to
 * read mid-typing). The active page is passed in as `current` so the
 * matching link gets the highlight treatment.
 *
 * If the user is anonymous (visiting from a public route), the user-chip
 * + sign-out cluster collapses to a single "Sign in" link.
 */
export type NavPage = 'dashboard' | 'test' | 'duel' | 'ghost' | 'history' | 'themes' | 'friends';

const LINKS: { id: NavPage; label: string; to: string }[] = [
  { id: 'dashboard', label: 'Dashboard', to: '/dashboard' },
  { id: 'test',      label: 'Test',      to: '/test' },
  { id: 'duel',      label: 'Duel',      to: '/duel' },
  { id: 'ghost',     label: 'Ghost',     to: '/ghost' },
  { id: 'friends',   label: 'Friends',   to: '/friends' },
  { id: 'history',   label: 'History',   to: '/history' },
  { id: 'themes',    label: 'Themes',    to: '/themes' },
];

interface Props {
  current?: NavPage;
}

export function AppNav({ current }: Props) {
  const navigate = useNavigate();
  const { user, signOut } = useUser();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      navigate('/login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <header className={styles.nav} data-tour="app-nav">
      <Link to="/" className={styles.brand}>
        <span className={styles.brandMark} aria-hidden />
        <span>TypeReal</span>
      </Link>

      <nav className={styles.navLinks} aria-label="Primary">
        {LINKS.map((l) => (
          <Link
            key={l.id}
            to={l.to}
            className={l.id === current ? styles.navLinkActive : undefined}
            aria-current={l.id === current ? 'page' : undefined}
          >
            {l.label}
          </Link>
        ))}
      </nav>

      <div className={styles.navActions}>
        {user ? (
          <>
            <NotificationBell />
            <div className={styles.userChip} title={user.email ?? ''}>
              <Avatar user={user} />
              <span className={styles.userName}>{user.displayName}</span>
            </div>
            <button
              className={styles.signOutBtn}
              onClick={handleSignOut}
              disabled={signingOut}
              data-loading={signingOut ? 'true' : undefined}
              aria-busy={signingOut || undefined}
            >
              {signingOut ? 'Signing out' : 'Sign out'}
            </button>
          </>
        ) : (
          <Link to="/login" className={styles.signInLink}>
            Sign in →
          </Link>
        )}
      </div>
    </header>
  );
}

function Avatar({ user }: { user: PublicUser }) {
  const initial = (user.displayName[0] ?? 'T').toUpperCase();
  return <span className={styles.avatarText}>{initial}</span>;
}
