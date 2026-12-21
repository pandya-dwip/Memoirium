import { DEFAULT_SETTINGS } from '@/app/app.config';
import type { DiaryDate, DiaryEntry, DiaryEntryInput } from '@/types/diary.types';
import { nowIso } from '@/utils/date.utils';
import { assertDiaryDate, assertDiaryEntryInput } from '@/utils/validation.utils';
import { db } from './db';
import { DuplicateEntryError, EntryNotFoundError, isConstraintError } from './errors';

/**
 * All diary-entry persistence goes through this module. UI code never touches `db` directly.
 * Entries are addressed by their calendar date, which is unique.
 */

function buildEntry(date: DiaryDate, input: DiaryEntryInput): DiaryEntry {
  const timestamp = nowIso();
  return {
    id: crypto.randomUUID(),
    date,
    content: input.content ?? '',
    mood: input.mood ?? null,
    inkColor: input.inkColor ?? DEFAULT_SETTINGS.selectedInkColor,
    photos: input.photos ?? [],
    isSpecialMemory: input.isSpecialMemory ?? false,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export async function getEntryByDate(date: DiaryDate): Promise<DiaryEntry | undefined> {
  assertDiaryDate(date);
  return db.entries.where('date').equals(date).first();
}

/**
 * Creates the entry for `date`.
 * @throws DuplicateEntryError if that date already has an entry (enforced by the unique index).
 */
export async function createEntry(date: DiaryDate, input: DiaryEntryInput = {}): Promise<DiaryEntry> {
  assertDiaryDate(date);
  assertDiaryEntryInput(input);
  const entry = buildEntry(date, input);
  try {
    await db.entries.add(entry);
  } catch (error) {
    if (isConstraintError(error)) throw new DuplicateEntryError(date);
    throw error;
  }
  return entry;
}

/**
 * Applies a partial update to the entry for `date`.
 * @throws EntryNotFoundError if there is no entry for that date.
 */
export async function updateEntry(date: DiaryDate, changes: DiaryEntryInput): Promise<DiaryEntry> {
  assertDiaryDate(date);
  assertDiaryEntryInput(changes);
  return db.transaction('rw', db.entries, async () => {
    const existing = await db.entries.where('date').equals(date).first();
    if (!existing) throw new EntryNotFoundError(date);
    const updated: DiaryEntry = { ...existing, ...changes, updatedAt: nowIso() };
    await db.entries.put(updated);
    return updated;
  });
}

/**
 * Creates the entry for `date` or updates it if it exists, atomically.
 * This is the call the autosave hook will use: it can never produce two entries for one day.
 */
export async function saveEntry(date: DiaryDate, input: DiaryEntryInput): Promise<DiaryEntry> {
  assertDiaryDate(date);
  assertDiaryEntryInput(input);
  return db.transaction('rw', db.entries, async () => {
    const existing = await db.entries.where('date').equals(date).first();
    const next: DiaryEntry = existing
      ? { ...existing, ...input, updatedAt: nowIso() }
      : buildEntry(date, input);
    await db.entries.put(next);
    return next;
  });
}

/** Deletes the entry for `date`. Returns true if an entry was removed. */
export async function deleteEntry(date: DiaryDate): Promise<boolean> {
  assertDiaryDate(date);
  const removed = await db.entries.where('date').equals(date).delete();
  return removed > 0;
}

/** Entries between two dates, inclusive, oldest first. `YYYY-MM-DD` sorts lexically = chronologically. */
export async function listEntriesInRange(from: DiaryDate, to: DiaryDate): Promise<DiaryEntry[]> {
  assertDiaryDate(from);
  assertDiaryDate(to);
  return db.entries.where('date').between(from, to, true, true).toArray();
}

/** Every entry date, sorted ascending. Cheap: reads only the index. */
export async function listEntryDates(): Promise<DiaryDate[]> {
  const keys = await db.entries.orderBy('date').keys();
  return keys.map(String);
}

export async function listAllEntries(): Promise<DiaryEntry[]> {
  return db.entries.orderBy('date').toArray();
}

export async function countEntries(): Promise<number> {
  return db.entries.count();
}
