import Dexie, { type EntityTable } from 'dexie';
import { APP_CONFIG } from '@/app/app.config';
import type { DiaryEntry } from '@/types/diary.types';
import type { SettingRecord } from '@/types/settings.types';

/**
 * The single IndexedDB database for MEMOIRIUM.
 *
 * Schema notes (Dexie syntax: first key is the primary key, `&` = unique index):
 *  - entries.id     primary key (UUID)
 *  - entries.&date  UNIQUE index: IndexedDB itself rejects a second entry for the same day
 *  - entries.mood / updatedAt  secondary indexes for future filtering and "recent" lists
 *  - settings.key   primary key: one row per setting (key/value store)
 *
 * `isSpecialMemory` is deliberately NOT indexed: IndexedDB cannot index booleans.
 *
 * Every schema change must add a new `this.version(n)` block. Never edit an existing one.
 */
export class MemoiriumDatabase extends Dexie {
  entries!: EntityTable<DiaryEntry, 'id'>;
  settings!: EntityTable<SettingRecord, 'key'>;

  constructor(name: string = APP_CONFIG.database.name) {
    super(name);

    this.version(1).stores({
      entries: 'id, &date, mood, updatedAt',
      settings: 'key',
    });
  }
}

export const db = new MemoiriumDatabase();

/** Opens the database explicitly so failures (private mode, quota, blocked upgrade) surface early. */
export async function openDatabase(): Promise<MemoiriumDatabase> {
  if (!db.isOpen()) {
    await db.open();
  }
  return db;
}
