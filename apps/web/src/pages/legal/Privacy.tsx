import { Link } from 'react-router-dom';
import styles from './Legal.module.css';

export default function Privacy() {
  return (
    <div className={styles.page}>
      <header className={styles.nav}>
        <Link to="/" className={styles.brand}>
          <span className={styles.brandMark} aria-hidden />
          <span>TypeReal</span>
        </Link>
        <span />
        <Link to="/" className={styles.backLink}>← Back to home</Link>
      </header>

      <main className={styles.main}>
        <div className={styles.eyebrow}>Privacy</div>
        <h1 className={styles.title}>What we keep, and why.</h1>
        <p className={styles.lede}>
          TypeReal is a typing app. We collect what we need to give you your
          history, race you against your past self, pair you with a friend in a
          duel, and remember the look you picked. Nothing more. This page is
          the honest version of all of that, written in plain English.
        </p>

        <Section num="01" title="What we collect">
          <p>
            If you create an account, we keep your <strong>email address</strong>{' '}
            and any <strong>display name</strong> you give us. If you sign in with
            Google, we receive your name, email, and profile picture from Google.
          </p>
          <p>
            When you complete a typing test while signed in, we save the{' '}
            <strong>result of that test</strong>. That includes your words per
            minute, your accuracy, the number of errors you made, the mode you
            picked, the time it took, and a second-by-second curve of your
            speed so we can draw the chart on the result screen.
          </p>
          <p>
            When you save a theme, we keep the <strong>colors you chose</strong>{' '}
            and the <strong>name you gave it</strong>. If you mark a theme as
            public so a friend can use it, the colors and name become reachable
            by anyone with the link.
          </p>
          <p>
            When you create or join a duel room, we keep the <strong>room
            code</strong>, the players in it, and the live positions of both
            cursors while the race is on. After the race ends or the room
            expires, the live position data is dropped.
          </p>
        </Section>

        <Section num="02" title="What we don't collect">
          <p>
            We do not track you across the web. We have no ad pixels, no
            third-party analytics that follow you between sites, and nothing
            that tries to build a profile of who you are outside of TypeReal.
          </p>
          <p>
            We do not sell your data to advertisers. There are no advertisers.
          </p>
          <p>
            We do not read or store the text you paste into custom mode beyond
            the test you just took. Once the run finishes and your result is
            saved, the passage itself is not retained as a separate record.
          </p>
        </Section>

        <Section num="03" title="Why we keep it">
          <p>
            Your test results power your <strong>history page</strong>, your{' '}
            <strong>dashboard charts</strong>, and the{' '}
            <strong>ghost cursor</strong> that paces you against your best
            previous run in the same mode. Without the results, none of those
            screens would have anything to show.
          </p>
          <p>
            Your saved themes are what make the app remember the way you like
            it to look. They follow you between devices when you sign in.
          </p>
          <p>
            Duel data exists for the length of the race. The server holds the
            truth about both positions so that what you see on screen is what
            actually happened, and so a refreshed tab or a slow network does
            not turn a clean win into a phantom one.
          </p>
        </Section>

        <Section num="04" title="Cookies and sessions">
          <p>
            We set a single <strong>session cookie</strong> when you sign in.
            It is what tells our servers that the person typing on this device
            is still you. It is not used for tracking and it is not shared with
            anyone else. Sign out and the cookie is cleared.
          </p>
        </Section>

        <Section num="05" title="Third parties">
          <p>
            We use <strong>Resend</strong> to send the one-time sign-in links
            you receive over email. We use <strong>Google</strong> if you
            choose to sign in with a Google account. Both of these companies
            see only what is required to do the job we asked them to do, which
            is deliver an email or confirm an identity.
          </p>
          <p>
            We do not pass your typing results, themes, or duel data to any
            outside service.
          </p>
        </Section>

        <Section num="06" title="Your data, your call">
          <p>
            You can ask us to <strong>delete your account</strong> and
            everything attached to it. You can ask for an{' '}
            <strong>export</strong> of every test result, every theme, and
            every match you played. Either request is handled by a human,
            usually within a few days.
          </p>
          <p>
            Write to <a href="mailto:hello@typereal.app">hello@typereal.app</a>{' '}
            and we will take care of it.
          </p>
        </Section>

        <Section num="07" title="When this page changes">
          <p>
            If we change anything meaningful on this page, we will note the
            change here and, if you have an account, send you an email about
            it. We will not quietly start collecting something new without
            telling you.
          </p>
        </Section>

        <div className={styles.meta}>Last updated · May 2026</div>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerBrand}>
          <span className={styles.brandMark} aria-hidden />
          <span>TypeReal</span>
        </div>
        <div className={styles.footerLinks}>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms and Conditions</Link>
        </div>
        <div className={styles.footerMeta}>built May 2026</div>
      </footer>
    </div>
  );
}

function Section({
  num,
  title,
  children,
}: {
  num: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>
        <span className={styles.sectionNum}>{num}</span>
        <span>{title}</span>
      </h2>
      <div className={styles.sectionBody}>{children}</div>
    </section>
  );
}
