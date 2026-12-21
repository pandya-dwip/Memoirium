import type { AppSettings } from '@/types/settings.types';
import { countEntries } from './diary.repository';
import { openDatabase } from './db';
import { getAllSettings } from './settings.repository';

export interface StartupReport {
  databaseName: string;
  schemaVersion: number;
  entryCount: number;
  settings: AppSettings;
}

/** Opens IndexedDB and loads what the app needs before first render of the diary. Read-only. */
export async function initializeDatabase(): Promise<StartupReport> {
  const database = await openDatabase();
  const [entryCount, settings] = await Promise.all([countEntries(), getAllSettings()]);
  return {
    databaseName: database.name,
    schemaVersion: database.verno,
    entryCount,
    settings,
  };
}
