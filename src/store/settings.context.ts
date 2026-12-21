import { createContext, useContext } from 'react';
import type { AppSettings } from '@/types/settings.types';

export interface SettingsStore {
  /** False until the stored settings have been read; `settings` holds defaults until then. */
  ready: boolean;
  settings: AppSettings;
  /** Applies the change at once and writes it to IndexedDB (only the keys given). */
  update: (changes: Partial<AppSettings>) => Promise<void>;
  /** Re-reads settings written elsewhere (e.g. by the lock service). */
  reload: () => Promise<void>;
}

export const SettingsContext = createContext<SettingsStore | null>(null);

export function useSettings(): SettingsStore {
  const store = useContext(SettingsContext);
  if (!store) throw new Error('useSettings must be used inside <SettingsProvider>.');
  return store;
}
