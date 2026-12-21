import { DEFAULT_SETTINGS } from '@/app/app.config';
import { isBlankDraft, type DiaryDate, type DiaryEntry, type DiaryEntryInput, type EntryDraft } from '@/types/diary.types';
import { nowIso } from '@/utils/date.utils';
import { assertDiaryDate, assertDiaryEntryInput } from '@/utils/validation.utils';
import { db } from './db';
import { DuplicateEntryError, EntryNotFoundError, isConstraintError } from './errors';

/**
 * All diary-entry persistence goes through this module. UI code never touches `db` directly.
 * Entries are addressed by their calendar date, which is unique.
 */

export function buildEntry(date: DiaryDate, input: DiaryEntryInput): DiaryEntry {
  const timestamp = nowIso();
  return {
    id: crypto.randomUUID(),
    date,
    content: input.content ?? '',
    mood: input.mood ?? null,
    inkColor: input.inkColor ?? DEFAULT_SETTINGS.selectedInkColor,
    photos: input.photos ?? [],
    isSpecialMemory: input.isSpecialMemory ?? false,
    specialTitle: input.specialTitle ?? null,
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

/** The stored form of a draft's special-memory fields. */
function specialFields(draft: EntryDraft): Pick<DiaryEntry, 'isSpecialMemory' | 'specialTitle'> {
  const title = draft.specialTitle.trim();
  return { isSpecialMemory: draft.isSpecialMemory, specialTitle: draft.isSpecialMemory && title ? title : null };
}

/**
 * Writes the writer's whole draft for `date` in one transaction: the call the autosaver makes.
 * The draft is words, mood, ink and special-memory mark; photographs are never part of it and
 * are never touched here (see photo.repository.ts).
 *
 * - Non-blank draft: creates the entry, or updates it in place (same id, same `createdAt`,
 *   fresh `updatedAt`). Never a second entry for the date.
 * - Blank draft (no words, no mood, not special): removes the stored entry, so merely opening a
 *   page or erasing it back to empty leaves nothing behind. An entry holding photographs is
 *   kept (with its words cleared): erasing text never removes photographs.
 * - If nothing changed, nothing is written and `updatedAt` is left alone.
 *
 * Returns the stored entry, or null if the date now has none.
 */
export async function syncEntry(date: DiaryDate, draft: EntryDraft): Promise<DiaryEntry | null> {
  assertDiaryDate(date);
  assertDiaryEntryInput(draft);
  const special = specialFields(draft);
  return db.transaction('rw', db.entries, async () => {
    const existing = await db.entries.where('date').equals(date).first();
    if (isBlankDraft(draft) && !(existing && existing.photos.length > 0)) {
      if (existing) await db.entries.delete(existing.id);
      return null;
    }
    if (
      existing &&
      existing.content === draft.content &&
      existing.mood === draft.mood &&
      existing.inkColor === draft.inkColor &&
      existing.isSpecialMemory === special.isSpecialMemory &&
      existing.specialTitle === special.specialTitle
    ) {
      return existing;
    }
    const fields = { content: draft.content, mood: draft.mood, inkColor: draft.inkColor, ...special };
    const next: DiaryEntry = existing ? { ...existing, ...fields, updatedAt: nowIso() } : buildEntry(date, fields);
    await db.entries.put(next);
    return next;
  });
}

/** Days in [from, to] with an entry, and which of them are special memories (for the almanac). */
export async function listEntryMarksInRange(
  from: DiaryDate,
  to: DiaryDate,
): Promise<{ written: DiaryDate[]; special: DiaryDate[] }> {
  assertDiaryDate(from);
  assertDiaryDate(to);
  const written: DiaryDate[] = [];
  const special: DiaryDate[] = [];
  // At most a month of entries: text only (images live in other tables).
  await db.entries
    .where('date')
    .between(from, to, true, true)
    .each((entry) => {
      written.push(entry.date);
      if (entry.isSpecialMemory) special.push(entry.date);
    });
  return { written, special };
}

/** Entries for several dates at once (e.g. both pages of a spread), keyed by date. Missing dates are absent. */
export async function getEntriesByDates(dates: readonly DiaryDate[]): Promise<Map<DiaryDate, DiaryEntry>> {
  dates.forEach(assertDiaryDate);
  const entries = await db.entries.where('date').anyOf([...dates]).toArray();
  return new Map(entries.map((entry) => [entry.date, entry]));
}

/** Dates in [from, to] that have an entry, ascending. Reads only the index (for the calendar). */
export async function listEntryDatesInRange(from: DiaryDate, to: DiaryDate): Promise<DiaryDate[]> {
  assertDiaryDate(from);
  assertDiaryDate(to);
  const keys = await db.entries.where('date').between(from, to, true, true).keys();
  return keys.map(String);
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
