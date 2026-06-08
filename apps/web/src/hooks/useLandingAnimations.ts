import { useEffect } from 'react';

/**
 * Wires up the landing page intro timeline + per-section scroll reveals.
 * All animations are transform/opacity only - composited, no layout cost.
 *
 * Respects `prefers-reduced-motion: reduce` - bails out and leaves elements
 * in their final state.
 */
export function useLandingAnimations() {
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;

    let cancelled = false;
    let cleanup: (() => void) | null = null;

    const scheduleStart = () => {
      void start();
    };

    let cancelStart: () => void;
    if (typeof window.requestIdleCallback === 'function') {
      const idleId = window.requestIdleCallback(scheduleStart, { timeout: 1800 });
      cancelStart = () => window.cancelIdleCallback(idleId);
    } else {
      const timeoutId = window.setTimeout(scheduleStart, 800);
      cancelStart = () => window.clearTimeout(timeoutId);
    }

    async function start() {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([
        import('gsap'),
        import('gsap/ScrollTrigger'),
      ]);
      if (cancelled) return;

      gsap.registerPlugin(ScrollTrigger);
      const ctx = gsap.context(() => {
      // INTRO TIMELINE -----------------------------------------------------
      // Hero pieces stagger in once on mount. Nothing animates that isn't
      // already in its final shape - we just lift the curtain.
      const tl = gsap.timeline({
        defaults: { ease: 'power3.out', duration: 0.7 },
      });

      tl.from('[data-anim="nav"]', { y: -12, opacity: 0, duration: 0.5 })
        .from('[data-anim="headline"]', { y: 24, opacity: 0 }, '-=0.2')
        .from('[data-anim="tagline"]', { y: 18, opacity: 0 }, '-=0.45')
        .from('[data-anim="lede"]', { y: 18, opacity: 0 }, '-=0.45')
        .from('[data-anim="cta"]', { y: 14, opacity: 0 }, '-=0.45')
        .from(
          '[data-anim="bullets"] > li',
          { y: 10, opacity: 0, stagger: 0.06, duration: 0.5 },
          '-=0.4',
        );

      // SECTION REVEALS ----------------------------------------------------
      // Each .section fades up as it enters the viewport. once: true so the
      // reveal happens a single time per section.
      const sections = gsap.utils.toArray<HTMLElement>('[data-anim="section"]');
      sections.forEach((section) => {
        gsap.from(section, {
          y: 28,
          opacity: 0,
          duration: 0.8,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: section,
            start: 'top 85%',
            toggleActions: 'play none none none',
          },
        });
      });

      // CTA BANNER ---------------------------------------------------------
      // The banner gets a slightly chunkier entry so it lands with weight.
      const banner = document.querySelector('[data-anim="banner"]');
      if (banner) {
        gsap.from(banner, {
          y: 40,
          opacity: 0,
          duration: 0.9,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: banner,
            start: 'top 88%',
            toggleActions: 'play none none none',
          },
        });
      }
      });

      cleanup = () => ctx.revert();
    }

    return () => {
      cancelled = true;
      cancelStart();
      cleanup?.();
    };
  }, []);
}
