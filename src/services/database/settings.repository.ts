import { DEFAULT_SETTINGS } from '@/app/app.config';
import type { AppSettings, SettingKey, SettingRecord } from '@/types/settings.types';
import { nowIso } from '@/utils/date.utils';
import { db } from './db';

/**
 * Settings are stored one row per key, so changing one preference never rewrites the others,
 * and new settings added in later milestones need no migration: missing keys fall back to defaults.
 */

export async function getSetting<K extends SettingKey>(key: K): Promise<AppSettings[K]> {
  const record = (await db.settings.get(key)) as SettingRecord<K> | undefined;
  return record ? record.value : DEFAULT_SETTINGS[key];
}

export async function setSetting<K extends SettingKey>(key: K, value: AppSettings[K]): Promise<void> {
  const record: SettingRecord<K> = { key, value, updatedAt: nowIso() };
  await db.settings.put(record as SettingRecord);
}

/** All settings, with defaults filled in for anything never saved. */
export async function getAllSettings(): Promise<AppSettings> {
  const records = await db.settings.toArray();
  const stored: Partial<AppSettings> = {};
  for (const { key, value } of records) {
    if (key in DEFAULT_SETTINGS) {
      (stored as Record<string, unknown>)[key] = value;
    }
  }
  return { ...DEFAULT_SETTINGS, ...stored };
}

/** Saves several settings in one transaction. */
export async function updateSettings(changes: Partial<AppSettings>): Promise<AppSettings> {
  const timestamp = nowIso();
  const records = (Object.keys(changes) as SettingKey[]).map(
    (key): SettingRecord => ({ key, value: changes[key] as AppSettings[typeof key], updatedAt: timestamp }),
  );
  await db.settings.bulkPut(records);
  return getAllSettings();
}

/** Removes every stored setting so the defaults apply again. */
export async function resetSettings(): Promise<void> {
  await db.settings.clear();
}
