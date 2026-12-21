import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_SETTINGS } from '@/app/app.config';
import { getAllSettings, updateSettings } from '@/services/database/settings.repository';
import type { AppSettings } from '@/types/settings.types';
import { SettingsContext, type SettingsStore } from './settings.context';

/**
 * App-wide preferences (atmosphere, sound, lock), read once from the settings repository and
 * written through on change. IndexedDB stays the source of truth: a failed write is logged and
 * the stored values are read back.
 */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ ready: boolean; settings: AppSettings }>({ ready: false, settings: DEFAULT_SETTINGS });

  const reload = useCallback(async () => {
    try {
      const settings = await getAllSettings();
      setState({ ready: true, settings });
    } catch (error) {
      console.error('[memoirium] Could not read settings', error);
      setState((prev) => ({ ...prev, ready: true }));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const update = useCallback(
    async (changes: Partial<AppSettings>) => {
      setState((prev) => ({ ...prev, settings: { ...prev.settings, ...changes } }));
      try {
        await updateSettings(changes);
      } catch (error) {
        console.error('[memoirium] Could not save settings', error);
        await reload();
      }
    },
    [reload],
  );

  const value = useMemo<SettingsStore>(() => ({ ...state, update, reload }), [state, update, reload]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}
