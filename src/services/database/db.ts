import Dexie, { type EntityTable } from 'dexie';
import { APP_CONFIG } from '@/app/app.config';
import { INK_COLORS, LEGACY_INK_MAP, type DiaryEntry, type InkColor } from '@/types/diary.types';
import { LEGACY_MOOD_MAP, MOODS, type Mood } from '@/types/mood.types';
import type { SettingRecord } from '@/types/settings.types';

const migrateMood = (value: unknown): Mood | null =>
  typeof value !== 'string' ? null : (MOODS as readonly string[]).includes(value) ? (value as Mood) : (LEGACY_MOOD_MAP[value] ?? null);

const migrateInk = (value: unknown): InkColor =>
  typeof value === 'string' && (INK_COLORS as readonly string[]).includes(value)
    ? (value as InkColor)
    : ((typeof value === 'string' ? LEGACY_INK_MAP[value] : undefined) ?? 'classic-black');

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

    // v2 (M3): the mood and ink vocabularies changed. Same indexes; existing values are mapped to
    // their closest new equivalent so no entry is lost or left with an unknown value.
    this.version(2)
      .stores({
        entries: 'id, &date, mood, updatedAt',
        settings: 'key',
      })
      .upgrade(async (tx) => {
        await tx
          .table<DiaryEntry, string>('entries')
          .toCollection()
          .modify((entry) => {
            entry.mood = migrateMood(entry.mood);
            entry.inkColor = migrateInk(entry.inkColor);
          });
        await tx
          .table<SettingRecord, string>('settings')
          .where('key')
          .equals('selectedInkColor')
          .modify((record) => {
            record.value = migrateInk(record.value);
          });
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
