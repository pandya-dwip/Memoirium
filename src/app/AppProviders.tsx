import type { ReactNode } from 'react';
import { MotionConfig } from 'framer-motion';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { AudioProvider } from '@/store/AudioProvider';
import { SettingsProvider } from '@/store/SettingsProvider';

interface AppProvidersProps {
  children: ReactNode;
}

/**
 * Every app-wide wrapper lives here, so App.tsx stays about the scene.
 * - ErrorBoundary: last-resort crash screen.
 * - MotionConfig: Framer Motion honours the OS "reduce motion" setting and shares a default easing.
 * - SettingsProvider: preferences shared by the room, the sounds, the lock and the desk tools.
 * - AudioProvider: the one sound engine, fed by those settings.
 */
export function AppProviders({ children }: AppProvidersProps) {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user" transition={{ duration: 0.3, ease: [0.22, 0.61, 0.36, 1] }}>
        <SettingsProvider>
          <AudioProvider>{children}</AudioProvider>
        </SettingsProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
