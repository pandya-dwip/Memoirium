import { db } from '@/services/database/db';
import { asBlob, toStorable } from '@/services/database/images';
import { isQuotaError } from '@/services/database/storage';
import type { DiaryEntry, PhotoRecord, StoredImage } from '@/types/diary.types';
import type { SettingRecord } from '@/types/settings.types';
import { nowIso, toDiaryDate } from '@/utils/date.utils';
import { formatDiaryHeading } from '@/utils/formatting.utils';
import { BACKUP_SETTING_KEYS, sha256Hex } from './backup.format';
import type { RestoredPhoto, ValidatedBackup } from './backup.validate';

/**
 * Restoring a validated backup. Both modes write in ONE IndexedDB transaction over every table
 * they touch, so a failure part-way (a full disk, a closed tab) rolls everything back and the
 * diary is exactly as it was. Nothing that needs to wait for anything other than IndexedDB
 * (decoding, hashing) happens inside the transaction: it is all done beforehand.
 *
 * Replace: the backup becomes the diary. Entries and photographs are cleared and rewritten, and
 *   the backup's preferences are applied. The PIN lock, its attempt count and this
 *   installation's backup status are never touched.
 * Merge: the backup is added to the diary. Days only in the backup are added; days in both are
 *   handled by the chosen `ConflictPolicy`; photographs are never removed, and a photograph
 *   already on that day (same bytes) is not added twice. Preferences are not changed.
 */

/** What to do with a day that is in both the diary and the backup, with different writing. */
export type ConflictPolicy =
  /** The diary's page stays as it is; the backup's version of that day is not used. */
  | 'keep-existing'
  /** The backup's words, mood, ink and special mark replace the page's; photographs from both are kept. */
  | 'use-backup'
  /** Both writings are kept on the page: the diary's first, then the backup's under a dated line. */
  | 'keep-both';

export type ImportMode = 'replace' | 'merge';

export interface ImportPlan {
  current: { entries: number; photos: number };
  /** Days only in the backup. */
  newDates: string[];
  /** Days in both with exactly the same writing, mood, ink and special mark. */
  identicalDates: string[];
  /** Days in both whose pages differ. */
  conflictDates: string[];
  /** Backup photographs already on the same day in the diary (identical bytes). */
  duplicatePhotos: number;
}

export interface ImportReport {
  mode: ImportMode;
  entriesAdded: number;
  entriesIdentical: number;
  conflictsKept: number;
  conflictsReplaced: number;
  conflictsCombined: number;
  photosAdded: number;
  photosAlreadyPresent: number;
  /** Photographs of days whose diary page was kept, which were therefore not added. */
  photosNotAdded: number;
  /** Photographs or entries given a new id because theirs was already used in this diary. */
  idsRenamed: number;
  preferencesRestored: boolean;
}

export class RestoreError extends Error {
  constructor(
    message: string,
    override readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'RestoreError';
  }
}

const sameWriting = (a: DiaryEntry, b: DiaryEntry) =>
  a.content === b.content &&
  a.mood === b.mood &&
  a.inkColor === b.inkColor &&
  a.isSpecialMemory === b.isSpecialMemory &&
  (a.specialTitle ?? null) === (b.specialTitle ?? null);

interface StorablePhoto {
  record: PhotoRecord;
  original: StoredImage | null;
}

/** The backup's images in the form this browser stores them, prepared before any transaction. */
async function storable(photos: RestoredPhoto[]): Promise<Map<string, StorablePhoto>> {
  const out = new Map<string, StorablePhoto>();
  for (const photo of photos) {
    const thumbnail = await toStorable(asBlob(photo.record.thumbnail) as Blob);
    out.set(photo.record.id, { record: { ...photo.record, thumbnail }, original: photo.original ? await toStorable(photo.original) : null });
  }
  return out;
}

/** Hashes of the photographs already on the given days, keyed by date. */
async function existingPhotoHashes(dates: string[]): Promise<Map<string, Set<string>>> {
  const hashes = new Map<string, Set<string>>();
  if (!dates.length) return hashes;
  const records = await db.photos.where('date').anyOf(dates).toArray();
  for (const record of records) {
    const blob = asBlob((await db.photoBlobs.get(record.id))?.blob) ?? asBlob(record.thumbnail);
    if (!blob) continue;
    const hash = await sha256Hex(new Uint8Array(await blob.arrayBuffer()));
    hashes.set(record.date, (hashes.get(record.date) ?? new Set()).add(hash));
  }
  return hashes;
}

/** What restoring would do, for the preview. Reads only. */
export async function planImport(backup: ValidatedBackup): Promise<ImportPlan> {
  const dates = backup.entries.map((entry) => entry.date);
  const [existing, entryCount, photoCount] = await Promise.all([
    db.entries.where('date').anyOf(dates).toArray(),
    db.entries.count(),
    db.photos.count(),
  ]);
  const byDate = new Map(existing.map((entry) => [entry.date, entry]));
  const plan: ImportPlan = { current: { entries: entryCount, photos: photoCount }, newDates: [], identicalDates: [], conflictDates: [], duplicatePhotos: 0 };
  for (const entry of backup.entries) {
    const mine = byDate.get(entry.date);
    if (!mine) plan.newDates.push(entry.date);
    else if (sameWriting(mine, entry)) plan.identicalDates.push(entry.date);
    else plan.conflictDates.push(entry.date);
  }
  const hashes = await existingPhotoHashes([...byDate.keys()]);
  plan.duplicatePhotos = backup.photos.filter((photo) => hashes.get(photo.record.date)?.has(photo.sha256)).length;
  return plan;
}

function describeFailure(error: unknown): RestoreError {
  if (isQuotaError(error)) {
    return new RestoreError('There is not enough storage space in this browser to restore the backup. Nothing was changed.', error);
  }
  if (error instanceof RestoreError) return error;
  return new RestoreError('The backup could not be restored. Nothing was changed.', error);
}

/** The backup becomes the diary, in one transaction. */
export async function restoreReplace(backup: ValidatedBackup): Promise<ImportReport> {
  const timestamp = nowIso();
  const settings: SettingRecord[] = BACKUP_SETTING_KEYS.filter((key) => key in backup.settings).map(
    (key) => ({ key, value: backup.settings[key], updatedAt: timestamp }) as SettingRecord,
  );
  try {
    const images = [...(await storable(backup.photos)).values()];
    await db.transaction('rw', db.entries, db.photos, db.photoBlobs, db.settings, async () => {
      await Promise.all([db.entries.clear(), db.photos.clear(), db.photoBlobs.clear()]);
      await db.entries.bulkAdd(backup.entries.map((entry) => ({ ...entry, photos: [...entry.photos] })));
      await db.photos.bulkAdd(images.map((photo) => photo.record));
      await db.photoBlobs.bulkAdd(images.flatMap((photo) => (photo.original ? [{ id: photo.record.id, blob: photo.original }] : [])));
      if (settings.length) await db.settings.bulkPut(settings);
    });
  } catch (error) {
    throw describeFailure(error);
  }
  return {
    mode: 'replace',
    entriesAdded: backup.entries.length,
    entriesIdentical: 0,
    conflictsKept: 0,
    conflictsReplaced: 0,
    conflictsCombined: 0,
    photosAdded: backup.photos.length,
    photosAlreadyPresent: 0,
    photosNotAdded: 0,
    idsRenamed: 0,
    preferencesRestored: settings.length > 0,
  };
}

/** The line written between two writings of the same day when both are kept. */
export function combineLabel(exportedAt: string): string {
  return `— From the backup of ${formatDiaryHeading(toDiaryDate(new Date(exportedAt)))} —`;
}

export function combineEntries(mine: DiaryEntry, theirs: DiaryEntry, exportedAt: string): Pick<DiaryEntry, 'content' | 'mood' | 'inkColor' | 'isSpecialMemory' | 'specialTitle'> {
  const content =
    theirs.content.trim() === '' || theirs.content === mine.content
      ? mine.content
      : mine.content.trim() === ''
        ? theirs.content
        : `${mine.content.trimEnd()}\n\n${combineLabel(exportedAt)}\n${theirs.content}`;
  const isSpecialMemory = mine.isSpecialMemory || theirs.isSpecialMemory;
  return {
    content,
    mood: mine.mood ?? theirs.mood,
    inkColor: mine.inkColor,
    isSpecialMemory,
    specialTitle: isSpecialMemory ? (mine.specialTitle ?? theirs.specialTitle) : null,
  };
}

/** The backup is added to the diary, in one transaction. Existing pages change only as `policy` says. */
export async function restoreMerge(backup: ValidatedBackup, policy: ConflictPolicy): Promise<ImportReport> {
  const dates = backup.entries.map((entry) => entry.date);
  const before = await db.entries.where('date').anyOf(dates).toArray();
  const hashes = await existingPhotoHashes(before.map((entry) => entry.date));
  const photosById = new Map<string, RestoredPhoto>(backup.photos.map((photo) => [photo.record.id, photo]));
  let images: Map<string, StorablePhoto>;
  try {
    images = await storable(backup.photos);
  } catch (error) {
    throw describeFailure(error);
  }
  const report: ImportReport = {
    mode: 'merge',
    entriesAdded: 0,
    entriesIdentical: 0,
    conflictsKept: 0,
    conflictsReplaced: 0,
    conflictsCombined: 0,
    photosAdded: 0,
    photosAlreadyPresent: 0,
    photosNotAdded: 0,
    idsRenamed: 0,
    preferencesRestored: false,
  };

  try {
    await db.transaction('rw', db.entries, db.photos, db.photoBlobs, async () => {
      // The hashes above were read outside this transaction: make sure those pages are unchanged.
      const now = await db.entries.where('date').anyOf(dates).toArray();
      const stamp = (list: DiaryEntry[]) => list.map((e) => `${e.date}|${e.updatedAt}|${e.photos.join(',')}`).sort().join(';');
      if (stamp(now) !== stamp(before)) throw new RestoreError('The diary changed while the backup was being prepared. Nothing was changed; please try again.');

      const byDate = new Map(now.map((entry) => [entry.date, entry]));
      const usedPhotoIds = new Set((await db.photos.toCollection().primaryKeys()) as string[]);
      const usedEntryIds = new Set((await db.entries.toCollection().primaryKeys()) as string[]);
      const timestamp = nowIso();

      const addPhotos = async (ids: string[], date: string): Promise<string[]> => {
        const added: string[] = [];
        for (const id of ids) {
          const photo = photosById.get(id) as RestoredPhoto;
          // Compared only with what the diary held before: two identical prints in the backup stay two.
          if (hashes.get(date)?.has(photo.sha256)) {
            report.photosAlreadyPresent++;
            continue;
          }
          let newId = id;
          if (usedPhotoIds.has(newId)) {
            newId = crypto.randomUUID();
            report.idsRenamed++;
          }
          usedPhotoIds.add(newId);
          const image = images.get(id) as StorablePhoto;
          const record: PhotoRecord = { ...image.record, id: newId };
          await db.photos.add(record);
          if (image.original) await db.photoBlobs.add({ id: newId, blob: image.original });
          report.photosAdded++;
          added.push(newId);
        }
        return added;
      };

      for (const theirs of backup.entries) {
        const mine = byDate.get(theirs.date);
        if (!mine) {
          let id = theirs.id;
          if (usedEntryIds.has(id)) {
            id = crypto.randomUUID();
            report.idsRenamed++;
          }
          usedEntryIds.add(id);
          const photos = await addPhotos(theirs.photos, theirs.date);
          await db.entries.add({ ...theirs, id, photos });
          report.entriesAdded++;
          continue;
        }
        const identical = sameWriting(mine, theirs);
        if (!identical && policy === 'keep-existing') {
          report.conflictsKept++;
          report.photosNotAdded += theirs.photos.length;
          continue;
        }
        const photos = await addPhotos(theirs.photos, theirs.date);
        let writing: Partial<DiaryEntry> = {};
        if (identical) report.entriesIdentical++;
        else if (policy === 'use-backup') {
          report.conflictsReplaced++;
          writing = {
            content: theirs.content,
            mood: theirs.mood,
            inkColor: theirs.inkColor,
            isSpecialMemory: theirs.isSpecialMemory,
            specialTitle: theirs.specialTitle,
          };
        } else {
          report.conflictsCombined++;
          writing = combineEntries(mine, theirs, backup.exportedAt);
        }
        if (photos.length || Object.keys(writing).length) {
          await db.entries.put({ ...mine, ...writing, photos: [...mine.photos, ...photos], updatedAt: timestamp });
        }
      }
    });
  } catch (error) {
    throw describeFailure(error);
  }
  return report;
}
