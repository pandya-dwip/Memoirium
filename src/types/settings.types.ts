import type { DiaryDate, InkColor } from './diary.types';

/**
 * Optional lock for the diary. Only a salted hash is ever stored — never the passphrase.
 * Implemented in a later milestone; the shape is fixed now so the schema is stable.
 */
export interface AppLockConfig {
  enabled: boolean;
  /** Hex-encoded hash of the passphrase (e.g. PBKDF2/SHA-256). */
  passphraseHash: string | null;
  /** Hex-encoded random salt. */
  salt: string | null;
  /** Optional hint shown on the lock screen. */
  hint: string | null;
}

export interface AppSettings {
  lastVisitedDate: DiaryDate | null;
  soundEffectsEnabled: boolean;
  ambientAudioEnabled: boolean;
  /** 0–1 master volume. */
  volume: number;
  selectedInkColor: InkColor;
  lock: AppLockConfig;
  /** Reduce motion regardless of OS preference. */
  reducedMotion: boolean;
}

/** The settings table is a key/value store: one row per setting. */
export type SettingKey = keyof AppSettings;

export interface SettingRecord<K extends SettingKey = SettingKey> {
  key: K;
  value: AppSettings[K];
  updatedAt: string;
}
