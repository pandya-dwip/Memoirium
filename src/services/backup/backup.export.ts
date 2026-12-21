import { APP_CONFIG } from '@/app/app.config';
import { db } from '@/services/database/db';
import { asBlob } from '@/services/database/images';
import type { DiaryEntry, PhotoBlobRecord, PhotoRecord } from '@/types/diary.types';
import type { SettingRecord } from '@/types/settings.types';
import { nowIso, toDiaryDate } from '@/utils/date.utils';
import {
  BACKUP_APP_ID,
  BACKUP_FORMAT_VERSION,
  BACKUP_KIND,
  BACKUP_SETTING_KEYS,
  HASH_ALGORITHM,
  backupFileName,
  bytesToBase64,
  canonicalJson,
  manifestOf,
  sha256Hex,
  type BackupEntry,
  type BackupFile,
  type BackupPhoto,
  type BackupSettings,
} from './backup.format';

export interface ExportProgress {
  photosDone: number;
  photosTotal: number;
}

export interface BackupResult {
  blob: Blob;
  fileName: string;
  exportedAt: string;
  counts: BackupFile['counts'];
  /** Photographs whose original image was already missing; their thumbnail was saved. */
  missingOriginals: number;
  /** Photograph ids listed by an entry but with no record at all; left out. */
  danglingPhotoIds: number;
}

interface Snapshot {
  entries: DiaryEntry[];
  photos: PhotoRecord[];
  blobs: Map<string, Blob>;
  settings: SettingRecord[];
}

/**
 * Everything at one instant: a single read-only transaction over all four tables, so the backup
 * never mixes an entry with a photograph list from a moment later. Blobs read from IndexedDB are
 * handles; their bytes are read one photograph at a time afterwards.
 */
async function readSnapshot(): Promise<Snapshot> {
  return db.transaction('r', db.entries, db.photos, db.photoBlobs, db.settings, async () => {
    const [entries, photos, blobRows, settings] = await Promise.all([
      db.entries.orderBy('date').toArray(),
      db.photos.toArray(),
      db.photoBlobs.toArray(),
      db.settings.toArray(),
    ]);
    const blobs = new Map<string, Blob>();
    for (const row of blobRows as PhotoBlobRecord[]) {
      const blob = asBlob(row.blob);
      if (blob) blobs.set(row.id, blob);
    }
    return { entries, photos, blobs, settings };
  });
}

function settingsOf(records: SettingRecord[]): BackupSettings {
  const settings: Record<string, unknown> = {};
  for (const record of records) {
    if ((BACKUP_SETTING_KEYS as readonly string[]).includes(record.key)) settings[record.key] = record.value;
  }
  return settings as BackupSettings;
}

async function encodeImage(blob: Blob): Promise<{ data: string; sha256: string; size: number }> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const [sha256, data] = [await sha256Hex(bytes), bytesToBase64(bytes)];
  return { data, sha256, size: bytes.length };
}

/**
 * Builds a complete backup file (see backup.format.ts). Photographs are encoded one at a time and
 * each finished piece of JSON becomes a small Blob part straight away, so the whole file never
 * exists as one string and at most one photograph's bytes are in memory at a time.
 */
export async function createBackup(onProgress?: (progress: ExportProgress) => void): Promise<BackupResult> {
  const snapshot = await readSnapshot();
  const exportedAt = nowIso();
  const photosById = new Map(snapshot.photos.map((photo) => [photo.id, photo]));

  let danglingPhotoIds = 0;
  const entries: BackupEntry[] = snapshot.entries.map((entry) => {
    const photos = entry.photos.filter((id) => photosById.get(id)?.date === entry.date);
    danglingPhotoIds += entry.photos.length - photos.length;
    return {
      id: entry.id,
      date: entry.date,
      content: entry.content,
      mood: entry.mood,
      inkColor: entry.inkColor,
      isSpecialMemory: entry.isSpecialMemory,
      specialTitle: entry.isSpecialMemory ? entry.specialTitle : null,
      photos,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    };
  });

  // Only photographs that belong to an entry, in page order: a stray record with no entry would
  // not be visible in the diary and could not be restored to a page.
  const ordered = entries.flatMap((entry) => entry.photos.map((id) => photosById.get(id) as PhotoRecord));
  const settings = settingsOf(snapshot.settings);
  const head = {
    app: BACKUP_APP_ID,
    kind: BACKUP_KIND,
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt,
    appVersion: APP_CONFIG.version,
    schemaVersion: db.verno,
    counts: {
      entries: entries.length,
      photos: ordered.length,
      specialMemories: entries.filter((entry) => entry.isSpecialMemory).length,
    },
  } as const;

  const parts: BlobPart[] = [];
  const write = (text: string) => parts.push(new Blob([text]));
  write(`{${JSON.stringify(head).slice(1, -1)},"settings":${JSON.stringify(settings)},"entries":${JSON.stringify(entries)},"photos":[`);

  const described: BackupPhoto[] = [];
  let missingOriginals = 0;
  for (const [index, photo] of ordered.entries()) {
    const small = asBlob(photo.thumbnail) ?? new Blob([]);
    const thumbnail = await encodeImage(small);
    const original = snapshot.blobs.get(photo.id);
    const full = original ? await encodeImage(original) : null;
    if (!full) missingOriginals++;
    const record: BackupPhoto = {
      id: photo.id,
      date: photo.date,
      type: full ? photo.type : small.type,
      width: photo.width,
      height: photo.height,
      size: full ? full.size : thumbnail.size,
      createdAt: photo.createdAt,
      sha256: full ? full.sha256 : thumbnail.sha256,
      data: full ? full.data : null,
      thumbnail: { type: small.type, size: thumbnail.size, sha256: thumbnail.sha256, data: thumbnail.data },
    };
    write(`${index > 0 ? ',' : ''}${JSON.stringify(record)}`);
    described.push({ ...record, data: record.data === null ? null : '', thumbnail: { ...record.thumbnail, data: '' } });
    onProgress?.({ photosDone: index + 1, photosTotal: ordered.length });
  }

  const manifest = await sha256Hex(canonicalJson(manifestOf({ ...head, settings, entries, photos: described })));
  write(`],"integrity":${JSON.stringify({ algorithm: HASH_ALGORITHM, manifest })}}`);

  return {
    blob: new Blob(parts, { type: 'application/json' }),
    fileName: backupFileName(toDiaryDate(new Date(exportedAt))),
    exportedAt,
    counts: head.counts,
    missingOriginals,
    danglingPhotoIds,
  };
}
