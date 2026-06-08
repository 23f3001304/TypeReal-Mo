import { useEffect, useState } from 'react';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useLandingAnimations } from '../../hooks/useLandingAnimations';
import { useUser } from '../../hooks/useUser';
import type { DemoStats } from '../../components/typing-demo';
import {
  CtaBanner,
  DuelSection,
  GhostSection,
  Hero,
  LandingFooter,
  LandingNav,
  QualityBarSection,
  ResultsSection,
  TestSection,
  ThemesSection,
} from './sections';
import styles from './Landing.module.css';

const ZERO_DEMO_STATS: DemoStats = {
  wpm: 0,
  rawWpm: 0,
  accuracy: 100,
  errors: 0,
  elapsedSec: 0,
};

export default function Landing() {
  const { user } = useUser();
  const isMobile = useIsMobile();
  const [theme, setTheme] = useState<'default' | 'paper'>('default');
  const [testStats, setTestStats] = useState<DemoStats>(ZERO_DEMO_STATS);
  const [opponentLead, setOpponentLead] = useState(0);
  const [ghostLead, setGhostLead] = useState(0);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useLandingAnimations();

  const signedIn = Boolean(user);

  return (
    <div className={styles.page}>
      <LandingNav
        theme={theme}
        signedIn={signedIn}
        onToggleTheme={() => setTheme((t) => (t === 'default' ? 'paper' : 'default'))}
      />

      <Hero signedIn={signedIn} isMobile={isMobile} />

      <TestSection stats={testStats} onStats={setTestStats} />
      <DuelSection opponentLead={opponentLead} onOpponentLead={setOpponentLead} />
      <GhostSection ghostLead={ghostLead} onGhostLead={setGhostLead} />

      <ThemesSection />
      <ResultsSection />
      <QualityBarSection />

      <CtaBanner signedIn={signedIn} isMobile={isMobile} />
      <LandingFooter />
    </div>
  );
}
