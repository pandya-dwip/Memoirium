import type { AppSettings } from '@/types/settings.types';

/** Static, build-time configuration. User-changeable values live in the settings table. */
export const APP_CONFIG = {
  name: 'Memoirium',
  version: '1.0.0',
  milestone: 'M5 — Data Management, Testing & Final Production Polish',
  database: {
    name: 'memoirium',
  },
  /** Quiet time after the last change before an entry is written to IndexedDB. */
  autosaveDelayMs: 800,
  photos: {
    /** Files above this are refused before decoding (a phone photo is typically 2–8 MB). */
    maxFileBytes: 30 * 1024 * 1024,
    /** Photographs per day. */
    maxPerDate: 12,
    /** Stored images are scaled down to this long edge (and re-encoded) when larger. */
    maxStoredEdge: 2560,
    /** Thumbnails shown on the page. */
    thumbnailEdge: 360,
  },
  lock: {
    /** PBKDF2-SHA-256 iterations (OWASP 2023 recommendation for SHA-256). */
    iterations: 600_000,
    /** Failures allowed before the first pause, the first pause, and the longest pause. */
    freeAttempts: 5,
    baseLockoutMs: 30_000,
    maxLockoutMs: 15 * 60_000,
  },
  backup: {
    /**
     * Largest backup file accepted for restoring. A backup is read as one string, and browsers
     * cap strings at roughly 512 MiB (V8) to 1 GiB, so larger files could not be read anyway.
     */
    maxFileBytes: 500 * 1024 * 1024,
    maxEntries: 200_000,
    maxPhotos: 50_000,
    /** Longest text accepted for one day's writing (about 300 printed pages). */
    maxContentChars: 1_000_000,
    /** Days of quiet after a reminder is dismissed. */
    snoozeDays: 7,
  },
} as const;

/** Values used for any setting the user has never changed. */
export const DEFAULT_SETTINGS: AppSettings = {
  lastVisitedDate: null,
  soundEffectsEnabled: true,
  effectsVolume: 0.5,
  penSoundEnabled: false,
  ambientAudioEnabled: false,
  ambientSound: 'rain',
  ambientVolume: 0.35,
  selectedInkColor: 'classic-black',
  atmosphere: 'auto',
  lock: {
    enabled: false,
    passphraseHash: null,
    salt: null,
    iterations: APP_CONFIG.lock.iterations,
    hint: null,
  },
  lockAttempts: { failures: 0, lockedUntil: null },
  reducedMotion: false,
  backupReminder: 'monthly',
  lastBackupAt: null,
  backupReminderSnoozedUntil: null,
};
