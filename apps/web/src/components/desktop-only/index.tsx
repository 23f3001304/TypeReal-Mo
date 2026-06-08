import { Link } from 'react-router-dom';
import styles from './styles.module.css';

interface Props {
  eyebrow?: string;
  title: string;
  body: string;
  primaryTo?: string;
  primaryLabel?: string;
  secondaryTo?: string;
  secondaryLabel?: string;
}

export function DesktopOnlyNotice({
  eyebrow = 'desktop only',
  title,
  body,
  primaryTo = '/',
  primaryLabel = 'Back home',
  secondaryTo,
  secondaryLabel,
}: Props) {
  return (
    <div className={styles.page}>
      <header className={styles.nav}>
        <Link to="/" className={styles.brand}>
          <span className={styles.brandMark} aria-hidden />
          <span>TypeReal</span>
        </Link>
      </header>

      <main className={styles.main}>
        <section className={styles.panel}>
          <div className={styles.eyebrow}>{eyebrow}</div>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.body}>{body}</p>
          <div className={styles.actions}>
            <Link to={primaryTo} className={styles.primary}>
              {primaryLabel}
            </Link>
            {secondaryTo && secondaryLabel && (
              <Link to={secondaryTo} className={styles.secondary}>
                {secondaryLabel}
              </Link>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
