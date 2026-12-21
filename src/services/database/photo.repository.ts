import { APP_CONFIG } from '@/app/app.config';
import type { DiaryDate, DiaryEntry, InkColor, PhotoRecord } from '@/types/diary.types';
import { nowIso } from '@/utils/date.utils';
import { assertDiaryDate, ValidationError } from '@/utils/validation.utils';
import { PhotoError, type ProcessedPhoto } from '@/services/photos/photo.service';
import { db } from './db';
import { buildEntry } from './diary.repository';
import { asBlob, toStorable } from './images';

/**
 * Photographs attached to diary dates.
 *
 * Each photograph is two rows with the same id: `photos` (metadata and a small thumbnail, read to
 * show a page) and `photoBlobs` (the full image, read only when the photograph is opened). The
 * date's entry lists the ids in `photos`, so the photograph belongs to that entry. Adding a
 * photograph to an empty day creates the entry (a memory of photographs only); removing one
 * never deletes the entry or touches its words, mood or ink.
 */

/** Attaches a processed photograph to `date`. `inkColor` is used only if the entry is new. */
export async function addPhoto(date: DiaryDate, photo: ProcessedPhoto, inkColor: InkColor): Promise<PhotoRecord> {
  assertDiaryDate(date);
  if (!(photo.full instanceof Blob) || !(photo.thumbnail instanceof Blob)) {
    throw new ValidationError('A photograph needs an image and a thumbnail.');
  }
  // Converted before the transaction (where the browser cannot store Blobs, this reads the bytes).
  const [thumbnail, full] = await Promise.all([toStorable(photo.thumbnail), toStorable(photo.full)]);
  const record: PhotoRecord = {
    id: crypto.randomUUID(),
    date,
    thumbnail,
    type: photo.full.type,
    width: photo.width,
    height: photo.height,
    size: photo.full.size,
    createdAt: nowIso(),
  };
  await db.transaction('rw', db.entries, db.photos, db.photoBlobs, async () => {
    const existing = await db.entries.where('date').equals(date).first();
    const entry: DiaryEntry = existing ?? buildEntry(date, { inkColor });
    if (entry.photos.length >= APP_CONFIG.photos.maxPerDate) {
      throw new PhotoError('limit', `A day can hold ${APP_CONFIG.photos.maxPerDate} photographs.`);
    }
    await db.photos.add(record);
    await db.photoBlobs.add({ id: record.id, blob: full });
    await db.entries.put({ ...entry, photos: [...entry.photos, record.id], updatedAt: nowIso() });
  });
  return record;
}

/**
 * Removes one photograph (metadata, image and its place in the entry's list).
 * The entry itself is kept, whatever else it holds. Returns false if there was no such photograph.
 */
export async function removePhoto(id: string): Promise<boolean> {
  return db.transaction('rw', db.entries, db.photos, db.photoBlobs, async () => {
    const record = await db.photos.get(id);
    await db.photoBlobs.delete(id);
    if (!record) return false;
    await db.photos.delete(id);
    const entry = await db.entries.where('date').equals(record.date).first();
    if (entry?.photos.includes(id)) {
      await db.entries.put({ ...entry, photos: entry.photos.filter((p) => p !== id), updatedAt: nowIso() });
    }
    return true;
  });
}

/** Photographs (metadata + thumbnails, no full images) for several dates, in the order attached. */
export async function listPhotosByDates(dates: readonly DiaryDate[]): Promise<Map<DiaryDate, PhotoRecord[]>> {
  dates.forEach(assertDiaryDate);
  const records = await db.photos.where('date').anyOf([...dates]).toArray();
  const byDate = new Map<DiaryDate, PhotoRecord[]>();
  for (const record of records.sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    byDate.set(record.date, [...(byDate.get(record.date) ?? []), record]);
  }
  return byDate;
}

/** The full image, or undefined if it is missing (the viewer then falls back to the thumbnail). */
export async function getPhotoImage(id: string): Promise<Blob | undefined> {
  return asBlob((await db.photoBlobs.get(id))?.blob);
}

export async function countPhotos(date: DiaryDate): Promise<number> {
  assertDiaryDate(date);
  return db.photos.where('date').equals(date).count();
}
