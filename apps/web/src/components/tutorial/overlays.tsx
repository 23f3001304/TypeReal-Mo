import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Button } from '../button';
import {
  SPOTLIGHT_PADDING,
  TOOLTIP_GAP,
  TOOLTIP_WIDTH,
} from './constants';
import type { IntroStep, PrepareContext, SpotlightStep } from './types';
import styles from './styles.module.css';

type PrimaryAction = {
  label: string;
  onClick: () => void;
  disabled?: boolean;
};

interface SpotRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

/**
 * Stop mousedown from bubbling so other components' document-level
 * outside-click listeners do not treat tutorial overlays as dismissals.
 */
function stopMouseEvent(e: { stopPropagation: () => void }) {
  e.stopPropagation();
}

export function NavigationWarning() {
  return (
    <motion.div
      className={styles.navWarning}
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.18 }}
      role="status"
      aria-live="polite"
    >
      Complete the tutorial or skip it to explore freely.
    </motion.div>
  );
}

export function IntroOverlay({
  step,
  index,
  total,
  isLast,
  onSkip,
  onBack,
  onNext,
}: {
  step: IntroStep;
  index: number;
  total: number;
  isLast: boolean;
  onSkip: () => void;
  onBack?: () => void;
  onNext: () => void;
}) {
  return (
    <motion.div
      className={styles.backdrop}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      role="dialog"
      aria-modal="true"
      aria-label="TypeReal tutorial"
      onClick={(e) => {
        if (e.target === e.currentTarget) onSkip();
      }}
    >
      <motion.div
        className={styles.card}
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 6, scale: 0.98 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      >
        <ProgressDots index={index} total={total} />
        <StepBody eyebrow={step.eyebrow} title={step.title} body={step.body} />
        <Actions
          onSkip={onSkip}
          onBack={onBack}
          primary={{ label: isLast ? 'Get typing' : 'Next →', onClick: onNext }}
        />
      </motion.div>
    </motion.div>
  );
}

export function SpotlightOverlay({
  step,
  prepareContext,
  index,
  total,
  isLast,
  onSkip,
  onBack,
  onNext,
}: {
  step: SpotlightStep;
  prepareContext: PrepareContext;
  index: number;
  total: number;
  isLast: boolean;
  onSkip: () => void;
  onBack?: () => void;
  onNext: () => void;
}) {
  const [rect, setRect] = useState<SpotRect | null>(null);
  const targetRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    let cancelled = false;
    let raf = 0;
    let observer: ResizeObserver | null = null;
    let firstSeenAt: number | null = null;
    const SETTLE_MS = 700;
    const FIND_TIMEOUT_MS = 2600;
    const startedAt = Date.now();

    const readAndSet = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      setRect((prev) => {
        if (prev && prev.top === r.top && prev.left === r.left
          && prev.width === r.width && prev.height === r.height) return prev;
        return { top: r.top, left: r.left, width: r.width, height: r.height };
      });
    };

    const tick = () => {
      if (cancelled) return;
      const el = document.querySelector<HTMLElement>(
        `[data-tour="${step.target}"]`,
      );

      if (!el) {
        if (Date.now() - startedAt > FIND_TIMEOUT_MS) return;
        raf = window.requestAnimationFrame(tick);
        return;
      }

      readAndSet(el);

      if (targetRef.current !== el) {
        observer?.disconnect();
        observer = new ResizeObserver(() => readAndSet(el));
        observer.observe(el);
      }
      targetRef.current = el;

      if (firstSeenAt === null) firstSeenAt = Date.now();
      if (Date.now() - firstSeenAt < SETTLE_MS) {
        raf = window.requestAnimationFrame(tick);
      }
    };

    const run = async () => {
      try {
        await step.prepare?.(prepareContext);
      } catch {
        // Missing targets keep the tooltip in fallback mode.
      }
      if (cancelled) return;
      tick();
    };
    void run();

    const onResize = () => {
      if (!targetRef.current) return;
      readAndSet(targetRef.current);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onResize, true);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onResize, true);
    };
  }, [prepareContext, step.target, step.prepare]);

  const tooltipPos = useMemo(() => {
    if (!rect) return null;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isNarrow = vw <= 640;
    const edgeGap = isNarrow ? 12 : 16;
    const tipWidth = Math.min(TOOLTIP_WIDTH, vw - edgeGap * 2);
    const tipHeightGuess = isNarrow ? Math.min(250, vh * 0.42) : 240;
    const placement = step.placement ?? 'auto';
    let top = rect.top + rect.height + TOOLTIP_GAP + SPOTLIGHT_PADDING;
    let left = rect.left + rect.width / 2 - tipWidth / 2;

    if (isNarrow) {
      const gap = TOOLTIP_GAP + SPOTLIGHT_PADDING;
      const spaceAbove = rect.top - edgeGap;
      const spaceBelow = vh - (rect.top + rect.height) - edgeGap;
      left = edgeGap;
      top = spaceBelow >= tipHeightGuess || spaceBelow >= spaceAbove
        ? rect.top + rect.height + gap
        : rect.top - tipHeightGuess - gap;
      top += step.tooltipOffsetY ?? 0;
      return {
        top: Math.max(edgeGap, Math.min(top, vh - tipHeightGuess - edgeGap)),
        left,
      };
    }

    if (placement === 'left') {
      top = rect.top + rect.height / 2 - tipHeightGuess / 2;
      left = rect.left - tipWidth - TOOLTIP_GAP - SPOTLIGHT_PADDING;
    } else if (placement === 'right') {
      top = rect.top + rect.height / 2 - tipHeightGuess / 2;
      left = rect.left + rect.width + TOOLTIP_GAP + SPOTLIGHT_PADDING;
    } else if (placement === 'top') {
      top = rect.top - tipHeightGuess - TOOLTIP_GAP - SPOTLIGHT_PADDING;
    } else if (placement === 'bottom') {
      top = rect.top + rect.height + TOOLTIP_GAP + SPOTLIGHT_PADDING;
    } else {
      const wantBelow = rect.top + rect.height + TOOLTIP_GAP + tipHeightGuess < vh;
      top = wantBelow
        ? rect.top + rect.height + TOOLTIP_GAP + SPOTLIGHT_PADDING
        : rect.top - tipHeightGuess - TOOLTIP_GAP - SPOTLIGHT_PADDING;
    }

    top += step.tooltipOffsetY ?? 0;
    left = Math.max(edgeGap, Math.min(left, vw - tipWidth - edgeGap));
    top = Math.max(edgeGap, Math.min(top, vh - tipHeightGuess - edgeGap));
    return { top, left };
  }, [rect, step.placement, step.tooltipOffsetY]);

  const padded = useMemo(() => {
    if (!rect) return null;
    return {
      top: rect.top - SPOTLIGHT_PADDING,
      left: rect.left - SPOTLIGHT_PADDING,
      width: rect.width + SPOTLIGHT_PADDING * 2,
      height: rect.height + SPOTLIGHT_PADDING * 2,
    };
  }, [rect]);

  return (
    <motion.div
      className={styles.spotRoot}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      role="dialog"
      aria-modal="true"
      aria-label="TypeReal tutorial"
    >
      {padded ? (
        <>
          <div
            className={styles.dim}
            onMouseDown={stopMouseEvent}
            style={{
              top: 0, left: 0, right: 0,
              height: Math.max(0, padded.top),
            }}
          />
          <div
            className={styles.dim}
            onMouseDown={stopMouseEvent}
            style={{
              top: padded.top, left: 0,
              width: Math.max(0, padded.left),
              height: padded.height,
            }}
          />
          <div
            className={styles.dim}
            onMouseDown={stopMouseEvent}
            style={{
              top: padded.top,
              left: padded.left + padded.width,
              right: 0,
              height: padded.height,
            }}
          />
          <div
            className={styles.dim}
            onMouseDown={stopMouseEvent}
            style={{
              top: padded.top + padded.height,
              left: 0, right: 0, bottom: 0,
            }}
          />

          <motion.div
            className={styles.ring}
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            style={{
              top: padded.top,
              left: padded.left,
              width: padded.width,
              height: padded.height,
            }}
          />
        </>
      ) : (
        <div className={styles.fallbackDim} onMouseDown={stopMouseEvent} />
      )}

      <motion.div
        className={styles.tooltip}
        onMouseDown={stopMouseEvent}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        style={
          tooltipPos
            ? { top: tooltipPos.top, left: tooltipPos.left }
            : undefined
        }
        data-fallback={tooltipPos ? undefined : 'true'}
      >
        <ProgressDots index={index} total={total} />
        <StepBody eyebrow={step.eyebrow} title={step.title} body={step.body} />
        <Actions
          onSkip={onSkip}
          onBack={onBack}
          primary={
            rect
              ? { label: isLast ? 'Get typing' : 'Next →', onClick: onNext }
              : { label: 'Finding target...', onClick: () => {}, disabled: true }
          }
        />
      </motion.div>
    </motion.div>
  );
}

function ProgressDots({ index, total }: { index: number; total: number }) {
  return (
    <div className={styles.progress} aria-hidden>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={styles.progressDot}
          data-state={i < index ? 'past' : i === index ? 'current' : 'future'}
        />
      ))}
    </div>
  );
}

function StepBody({
  eyebrow,
  title,
  body,
}: {
  eyebrow: string;
  title: string;
  body: ReactNode;
}) {
  return (
    <div className={styles.body}>
      <div className={styles.eyebrow}>{eyebrow}</div>
      <h2 className={styles.title}>{title}</h2>
      <div className={styles.text}>{body}</div>
    </div>
  );
}

function Actions({
  onSkip,
  onBack,
  primary,
}: {
  onSkip: () => void;
  onBack?: () => void;
  primary: PrimaryAction | null;
}) {
  return (
    <div className={styles.actions}>
      <button type="button" className={styles.skip} onClick={onSkip}>
        Skip tutorial
      </button>
      <div className={styles.stepActions}>
        {onBack && (
          <button type="button" className={styles.back} onClick={onBack}>
            ← Back
          </button>
        )}
        {primary && (
          <Button variant="primary" onClick={primary.onClick} disabled={primary.disabled}>
            {primary.label}
          </Button>
        )}
      </div>
    </div>
  );
}
