import type { AppSettings } from '@/types/settings.types';

/** Static, build-time configuration. User-changeable values live in the settings table. */
export const APP_CONFIG = {
  name: 'Memoirium',
  version: '0.1.0',
  milestone: 'M3 — Writing & Diary Management',
  database: {
    name: 'memoirium',
  },
  /** Quiet time after the last change before an entry is written to IndexedDB. */
  autosaveDelayMs: 800,
} as const;

/** Values used for any setting the user has never changed. */
export const DEFAULT_SETTINGS: AppSettings = {
  lastVisitedDate: null,
  soundEffectsEnabled: true,
  ambientAudioEnabled: false,
  volume: 0.6,
  selectedInkColor: 'classic-black',
  lock: {
    enabled: false,
    passphraseHash: null,
    salt: null,
    hint: null,
  },
  reducedMotion: false,
};
