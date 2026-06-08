import { type ReactNode } from 'react';

/**
 * Stable per-page shell. Keep this dependency-free so the first route does
 * not need the animation bundle unless that route imports it itself.
 */
export default function PageTransition({ children }: { children: ReactNode }) {
  return (
    <div style={{ minHeight: '100vh' }}>
      {children}
    </div>
  );
}
