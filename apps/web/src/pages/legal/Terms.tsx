import { Link } from 'react-router-dom';
import styles from './Legal.module.css';

export default function Terms() {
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
        <div className={styles.eyebrow}>Terms and Conditions</div>
        <h1 className={styles.title}>The deal, in plain English.</h1>
        <p className={styles.lede}>
          These terms cover what you can expect from TypeReal and what we
          expect from you. They are written so you can actually read them. If
          something here is unclear, write to us and we will explain it like
          humans, not lawyers.
        </p>

        <Section num="01" title="What TypeReal is">
          <p>
            TypeReal is a web application for practising typing. You can run a
            solo test, race a friend in a one-on-one duel, race the ghost of
            your own best run, save and share themes, and look back at the
            history of your results. By using the app, you agree to the terms
            on this page.
          </p>
        </Section>

        <Section num="02" title="Your account">
          <p>
            You can use a lot of TypeReal without an account. The moment you
            want your results saved, your themes remembered, or a duel room of
            your own, you will need to sign in. Sign-in is by one-time email
            link or by Google.
          </p>
          <p>
            You are responsible for the inbox attached to your account. If
            someone else gets into that inbox, they can get into TypeReal as
            you. Sign out on shared devices.
          </p>
          <p>
            You must be at least <strong>13 years old</strong> to create an
            account. If you are between 13 and the age of digital consent in
            your country, please make sure a parent or guardian is okay with
            it.
          </p>
        </Section>

        <Section num="03" title="How to use it well">
          <p>Don't:</p>
          <ul>
            <li>Try to break in, scrape the site, or hammer the API.</li>
            <li>
              Pretend to be someone else, or use the app to harass another
              player in a duel or through a shared theme name.
            </li>
            <li>
              Put illegal, hateful, or sexual content into custom passages,
              theme names, or display names. We will remove it and may close
              the account behind it.
            </li>
            <li>
              Use automation or any kind of macro to type for you. The point of
              the app is that <em>you</em> type. Cheated runs spoil the ghost
              feature for the only person it is built to serve, which is you.
            </li>
          </ul>
          <p>Do:</p>
          <ul>
            <li>Treat your opponents the way you want to be treated.</li>
            <li>
              Tell us if you find a bug, a security issue, or a piece of
              content that should not be on TypeReal. We respond.
            </li>
          </ul>
        </Section>

        <Section num="04" title="The themes you make">
          <p>
            When you save a theme, you keep all rights to your colors and the
            name you gave it. We do not claim ownership. If you mark a theme
            as public so a friend can use it through a link, you give us
            permission to host and serve that theme to anyone who has the
            link.
          </p>
          <p>
            Publishing is a one-way action. Once a theme is public, you cannot
            switch it back to private. The only way to stop us from serving it
            is to delete it.
          </p>
        </Section>

        <Section num="05" title="The app is provided as is">
          <p>
            We work hard to make TypeReal feel good and stay up, but we cannot
            promise it will be online every second of every day, or that every
            feature will behave exactly the same forever. The app is provided
            "as is" without warranties beyond what the law in your country
            requires us to give you.
          </p>
          <p>
            We are not liable for any indirect or consequential losses caused
            by using the app, like a missed deadline because your tab crashed
            mid-sprint, or a duel lost because the network slipped. We will
            still try our best to keep that from happening.
          </p>
        </Section>

        <Section num="06" title="If you stop, or we stop">
          <p>
            You can stop using TypeReal at any time. Write to us and we will
            delete your account and everything attached to it.
          </p>
          <p>
            We can close an account that breaks the rules in section 03, or
            that puts the service or its players at risk. We will tell you
            why, and where possible we will give you a chance to fix it first.
          </p>
        </Section>

        <Section num="07" title="When these terms change">
          <p>
            If we change anything meaningful here, we will note the change on
            this page and, if you have an account, send you an email about it.
            Continuing to use the app after a change means you accept the new
            version.
          </p>
        </Section>

        <Section num="08" title="How to reach us">
          <p>
            Questions, requests, or complaints about these terms: write to{' '}
            <a href="mailto:hello@typereal.app">hello@typereal.app</a>. A real
            person reads it.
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
