import { Link } from 'react-router-dom';
import styles from './NotFound.module.css';

export default function NotFound() {
  return (
    <div className={styles.page}>
      <header className={styles.nav}>
        <Link to="/" className={styles.brand}>
          <span className={styles.brandMark} aria-hidden />
          <span>TypeReal</span>
        </Link>
        <span />
        <Link to="/" className={styles.eyebrow} style={{ justifySelf: 'end' }}>
          ← Back to home
        </Link>
      </header>

      <main className={styles.main}>
        <div className={styles.eyebrow}>Page not found</div>

        <div className={styles.code}>
          <span>4</span>
          <span className={styles.caret} aria-hidden />
          <span>4</span>
        </div>

        <h1 className={styles.title}>This page has not been typed yet.</h1>
        {/* <p className={styles.body}>
          The URL you tried does not lead anywhere we recognise. Maybe it
          moved, maybe it never existed, maybe a single keystroke went sideways
          on its way into the address bar. Either way, the typing surface is
          where the good stuff lives.
        </p> */}

        <div className={styles.actions}>
          <Link to="/test" className={styles.primary}>Start typing →</Link>
          <Link to="/" className={styles.secondary}>Or head home</Link>
        </div>
      </main>

      <footer className={styles.footer}>
        <span>TypeReal · built May 2026</span>
        <span>
          <Link to="/privacy" style={{ color: 'inherit', textDecoration: 'none', marginRight: 12 }}>
            Privacy
          </Link>
          <Link to="/terms" style={{ color: 'inherit', textDecoration: 'none' }}>
            Terms
          </Link>
        </span>
      </footer>
    </div>
  );
}
