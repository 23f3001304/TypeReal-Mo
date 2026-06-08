/**
 * Top nav header for the Test page. Renders the brand, the auth-aware status
 * line ("Signed in" vs "Guest session"), the tutorial trigger, and the
 * sign-in / dashboard link.
 */

import { Link } from 'react-router-dom';
import styles from './Test.module.css';

interface Props {
  signedIn: boolean;
  onReopenTutorial: () => void;
}

export function TestNav({ signedIn, onReopenTutorial }: Props) {
  return (
    <header className={styles.nav}>
      <Link to="/" className={styles.brand}>
        <span className={styles.brandMark} aria-hidden />
        <span>TypeReal</span>
      </Link>

      <div className={styles.navStatus}>
        <span className={styles.statusDot} />
        <span>{signedIn ? 'Signed in · tests saved to dashboard' : 'Guest session · tests not saved'}</span>
      </div>

      <div className={styles.navRight}>
        <button type="button" className={styles.tutorialLink} onClick={onReopenTutorial}>
          Get tutorial
        </button>
        <Link to={signedIn ? '/dashboard' : '/login'} className={styles.signInLink}>
          {signedIn ? 'Dashboard →' : 'Sign in →'}
        </Link>
      </div>
    </header>
  );
}
