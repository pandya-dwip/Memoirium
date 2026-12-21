import type { DiaryDate, InkColor } from './diary.types';

/**
 * Optional PIN lock. Only a PBKDF2 derivation of the PIN and its random salt are stored, never
 * the PIN itself. This locks the app, it does not encrypt the stored diary (see lock.service.ts).
 */
export interface AppLockConfig {
  enabled: boolean;
  /** Hex-encoded PBKDF2-SHA-256 output for the PIN. */
  passphraseHash: string | null;
  /** Hex-encoded random salt, unique to this PIN. */
  salt: string | null;
  /** PBKDF2 iteration count used for `passphraseHash` (stored so it can be raised later). */
  iterations: number;
  /** Optional hint shown on the lock screen. */
  hint: string | null;
}

/** Failed PIN attempts, persisted so reloading the page does not reset the throttle. */
export interface LockAttempts {
  failures: number;
  /** ISO time before which no attempt is accepted, or null. */
  lockedUntil: string | null;
}

export const ATMOSPHERE_PERIODS = ['morning', 'afternoon', 'evening', 'night'] as const;
export type AtmospherePeriod = (typeof ATMOSPHERE_PERIODS)[number];
/** `auto` follows the local clock; a period name fixes the light. */
export type AtmospherePreference = 'auto' | AtmospherePeriod;

export const AMBIENT_SOUNDS = ['rain', 'wind', 'fireplace', 'night'] as const;
export type AmbientSound = (typeof AMBIENT_SOUNDS)[number];

export const BACKUP_REMINDERS = ['off', 'weekly', 'monthly', 'quarterly'] as const;
/** How often to suggest making a backup file. */
export type BackupReminder = (typeof BACKUP_REMINDERS)[number];

export interface AppSettings {
  lastVisitedDate: DiaryDate | null;
  /** Interaction sounds: clasp, cover, pages, ribbon. */
  soundEffectsEnabled: boolean;
  /** 0–1. */
  effectsVolume: number;
  /** The pen's faint scratch while writing (an interaction sound with its own switch). */
  penSoundEnabled: boolean;
  ambientAudioEnabled: boolean;
  ambientSound: AmbientSound;
  /** 0–1. */
  ambientVolume: number;
  selectedInkColor: InkColor;
  atmosphere: AtmospherePreference;
  lock: AppLockConfig;
  lockAttempts: LockAttempts;
  /** Reduce motion regardless of OS preference. */
  reducedMotion: boolean;
  backupReminder: BackupReminder;
  /**
   * When this installation last finished writing a backup file (ISO), or null. It records that a
   * file was made, not that the reader still has it.
   */
  lastBackupAt: string | null;
  /** A dismissed reminder stays quiet until this time (ISO), or null. */
  backupReminderSnoozedUntil: string | null;
}

/** The settings table is a key/value store: one row per setting. */
export type SettingKey = keyof AppSettings;

export interface SettingRecord<K extends SettingKey = SettingKey> {
  key: K;
  value: AppSettings[K];
  updatedAt: string;
}
