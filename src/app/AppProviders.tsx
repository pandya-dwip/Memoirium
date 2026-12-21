import type { ReactNode } from 'react';
import { MotionConfig } from 'framer-motion';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';

interface AppProvidersProps {
  children: ReactNode;
}

/**
 * Every app-wide wrapper lives here, so App.tsx stays about the scene.
 * - ErrorBoundary: last-resort crash screen.
 * - MotionConfig: Framer Motion honours the OS "reduce motion" setting and shares a default easing.
 * Settings/diary context providers (src/store) join this list in M3.
 */
export function AppProviders({ children }: AppProvidersProps) {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user" transition={{ duration: 0.3, ease: [0.22, 0.61, 0.36, 1] }}>
        {children}
      </MotionConfig>
    </ErrorBoundary>
  );
}
