/**
 * M5 backups: the file format, export, validation and corruption handling, replace and merge
 * restores (including failures part-way), PIN independence, and backup reminders.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_CONFIG, DEFAULT_SETTINGS } from '@/app/app.config';
import { createBackup } from '@/services/backup/backup.export';
import {
  BACKUP_FORMAT_VERSION,
  base64ToBytes,
  bytesToBase64,
  canonicalJson,
  manifestOf,
  sha256Hex,
  sniffImageType,
  type BackupFile,
} from '@/services/backup/backup.format';
import { combineLabel, planImport, restoreMerge, restoreReplace, RestoreError } from '@/services/backup/backup.import';
import { isBackupDue, recordBackup, shouldRemind, snoozeReminder, firstWrittenAt } from '@/services/backup/backup.status';
import { BackupError, formatMb, readBackupFile, validateBackup, type ValidatedBackup } from '@/services/backup/backup.validate';
import { db } from '@/services/database/db';
import { asBlob, canStoreBlobs, setBlobStorageForTesting } from '@/services/database/images';
import { createEntry, getEntryByDate, listAllEntries, saveEntry } from '@/services/database/diary.repository';
import { addPhoto, getPhotoImage, listPhotosByDates } from '@/services/database/photo.repository';
import { getAllSettings, getSetting, updateSettings } from '@/services/database/settings.repository';
import { checkPin, enableLock } from '@/services/lock/lock.service';
import type { ProcessedPhoto } from '@/services/photos/photo.service';

// Small byte arrays that carry real image signatures (enough for the format checks).
const SIGNATURES: Record<string, number[]> = {
  'image/jpeg': [0xff, 0xd8, 0xff, 0xe0],
  'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  'image/webp': [...'RIFF'].map((c) => c.charCodeAt(0)).concat([0, 0, 0, 0], [...'WEBP'].map((c) => c.charCodeAt(0))),
  'image/gif': [...'GIF89a'].map((c) => c.charCodeAt(0)),
};
function imageBytes(type: string, length: number, seed: number): Uint8Array {
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i++) bytes[i] = (i * 31 + seed * 17) & 0xff;
  const signature = SIGNATURES[type] as number[];
  if (length >= signature.length) bytes.set(signature);
  return bytes;
}
const imageBlob = (type: string, length: number, seed: number) => new Blob([imageBytes(type, length, seed)], { type });
const photo = (seed: number, type = 'image/jpeg', length = 5000): ProcessedPhoto => ({
  full: imageBlob(type, length, seed),
  thumbnail: imageBlob('image/webp', 300, seed + 1000),
  width: 1200,
  height: 800,
});
const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());
const textOf = async (blob: Blob) => blob.text();

async function backupText(): Promise<string> {
  return textOf((await createBackup()).blob);
}
async function backupJson(): Promise<BackupFile> {
  return JSON.parse(await backupText()) as BackupFile;
}
/** Re-signs a hand-edited backup, as a tool rewriting the manifest would (to test deeper checks). */
async function resign(file: BackupFile): Promise<string> {
  file.integrity.manifest = await sha256Hex(canonicalJson(manifestOf(file)));
  return JSON.stringify(file);
}
async function expectRejected(text: string, code: BackupError['code']): Promise<BackupError> {
  const error = await validateBackup(text).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(BackupError);
  expect((error as BackupError).code).toBe(code);
  return error as BackupError;
}

async function seedDiary() {
  await createEntry('2026-03-01', { content: 'First spring walk.', mood: 'happy', inkColor: 'royal-blue' });
  await createEntry('2026-06-15', { content: 'Grandmother turned 90.', isSpecialMemory: true, specialTitle: "Grandmother's 90th", inkColor: 'vintage-red' });
  await addPhoto('2026-06-15', photo(1), 'classic-black');
  await addPhoto('2026-06-15', photo(2, 'image/png'), 'classic-black');
  await addPhoto('2026-07-04', photo(3, 'image/webp'), 'dark-brown'); // a day of photographs only
  await updateSettings({ atmosphere: 'evening', ambientSound: 'fireplace', effectsVolume: 0.3, lastVisitedDate: '2026-06-15', selectedInkColor: 'vintage-red' });
}

async function wipe() {
  await Promise.all([db.entries.clear(), db.settings.clear(), db.photos.clear(), db.photoBlobs.clear()]);
}

beforeEach(async () => {
  await db.open();
  await wipe();
});
afterEach(() => {
  vi.restoreAllMocks();
  setBlobStorageForTesting(null);
});
afterAll(() => db.close());

describe('format helpers', () => {
  it('writes canonical JSON independent of key order, leaving out undefined members', () => {
    expect(canonicalJson({ b: 1, a: [2, { d: undefined, c: 'x' }] })).toBe('{"a":[2,{"c":"x"}],"b":1}');
    expect(canonicalJson({ a: [2, { c: 'x' }], b: 1 })).toBe(canonicalJson({ b: 1, a: [2, { c: 'x' }] }));
    expect(() => canonicalJson({ n: Number.NaN })).toThrow();
  });

  it('round-trips Base64 exactly, including large and odd-length data, and rejects malformed text', () => {
    for (const length of [0, 1, 2, 3, 4, 100_001]) {
      const bytes = imageBytes('image/jpeg', Math.max(length, 0), length);
      const text = bytesToBase64(bytes);
      expect(text).toBe(Buffer.from(bytes).toString('base64'));
      expect(base64ToBytes(text)).toEqual(bytes);
    }
    expect(base64ToBytes('abc')).toBeNull();
    expect(base64ToBytes('ab$=')).toBeNull();
    expect(base64ToBytes('YQ')).toBeNull(); // unpadded
  });

  it('describes sizes in KB, MB and GB', () => {
    expect(formatMb(300)).toBe('1 KB');
    expect(formatMb(72 * 1024)).toBe('72 KB');
    expect(formatMb(3.5 * 1024 * 1024)).toBe('3.5 MB');
    expect(formatMb(10 * 1024 ** 3)).toBe('10.0 GB');
  });

  it('recognises image files by their signature', () => {
    for (const type of Object.keys(SIGNATURES)) expect(sniffImageType(imageBytes(type, 40, 1))).toBe(type);
    const avif = new Uint8Array(40);
    avif.set([0, 0, 0, 0x20, ...[...'ftypavif'].map((c) => c.charCodeAt(0))]);
    expect(sniffImageType(avif)).toBe('image/avif');
    expect(sniffImageType(new TextEncoder().encode('hello, not an image'))).toBeNull();
  });
});

describe('export', () => {
  it('writes a versioned backup with every entry, photograph and preference', async () => {
    await seedDiary();
    const result = await createBackup();
    expect(result.fileName).toMatch(/^memoirium-backup-\d{4}-\d{2}-\d{2}\.json$/);
    expect(result.counts).toEqual({ entries: 3, photos: 3, specialMemories: 1 });
    expect(result.blob.type).toBe('application/json');

    const file = JSON.parse(await textOf(result.blob)) as BackupFile;
    expect(file).toMatchObject({ app: 'memoirium', kind: 'diary-backup', formatVersion: BACKUP_FORMAT_VERSION, appVersion: APP_CONFIG.version, schemaVersion: 3 });
    expect(file.exportedAt).toBe(result.exportedAt);
    expect(file.entries.map((e) => e.date)).toEqual(['2026-03-01', '2026-06-15', '2026-07-04']);
    expect(file.entries[1]).toMatchObject({ content: 'Grandmother turned 90.', isSpecialMemory: true, specialTitle: "Grandmother's 90th", inkColor: 'vintage-red' });
    expect(file.entries[0]).toMatchObject({ mood: 'happy', inkColor: 'royal-blue' });
    for (const entry of file.entries) {
      const stored = await getEntryByDate(entry.date);
      expect(entry.createdAt).toBe(stored?.createdAt);
      expect(entry.updatedAt).toBe(stored?.updatedAt);
      expect(entry.photos).toEqual(stored?.photos);
    }
    expect(file.settings).toMatchObject({ atmosphere: 'evening', ambientSound: 'fireplace', effectsVolume: 0.3, lastVisitedDate: '2026-06-15', selectedInkColor: 'vintage-red' });
  });

  it('contains the original photograph bytes, with matching checksums', async () => {
    await seedDiary();
    const file = await backupJson();
    const stored = [...(await listPhotosByDates(['2026-06-15', '2026-07-04'])).values()].flat();
    expect(file.photos).toHaveLength(3);
    for (const record of stored) {
      const exported = file.photos.find((p) => p.id === record.id);
      const original = await bytesOf((await getPhotoImage(record.id)) as Blob);
      expect(base64ToBytes(exported?.data as string)).toEqual(original);
      expect(exported?.sha256).toBe(await sha256Hex(original));
      expect(exported).toMatchObject({ type: record.type, width: 1200, height: 800, size: original.length, date: record.date, createdAt: record.createdAt });
      expect(base64ToBytes(exported?.thumbnail.data as string)).toEqual(await bytesOf(asBlob(record.thumbnail)!));
    }
  });

  it('never includes the PIN, its hash or salt, failed attempts or the backup status', async () => {
    await seedDiary();
    await enableLock('2468', 'street number');
    await updateSettings({ lockAttempts: { failures: 3, lockedUntil: null }, lastBackupAt: '2026-01-01T00:00:00.000Z' });
    const lock = await getSetting('lock');
    const text = await backupText();
    expect(text).not.toContain(lock.passphraseHash as string);
    expect(text).not.toContain(lock.salt as string);
    expect(text).not.toContain('2468');
    expect(text).not.toContain('street number');
    const file = JSON.parse(text) as BackupFile;
    expect(Object.keys(file.settings)).not.toEqual(expect.arrayContaining(['lock']));
    for (const key of ['lock', 'lockAttempts', 'lastBackupAt', 'backupReminderSnoozedUntil']) expect(file.settings).not.toHaveProperty(key);
  });

  it('backs up an empty diary', async () => {
    const file = await backupJson();
    expect(file.counts).toEqual({ entries: 0, photos: 0, specialMemories: 0 });
    expect((await validateBackup(JSON.stringify(file))).entries).toEqual([]);
  });

  it('keeps the small copy when a full image is already missing, and skips dangling photo ids', async () => {
    await seedDiary();
    const [first] = (await listPhotosByDates(['2026-06-15'])).get('2026-06-15') ?? [];
    await db.photoBlobs.delete(first?.id as string);
    const entry = (await getEntryByDate('2026-03-01'))!;
    await db.entries.put({ ...entry, photos: ['no-such-photo'] });

    const result = await createBackup();
    expect(result.missingOriginals).toBe(1);
    expect(result.danglingPhotoIds).toBe(1);
    const file = JSON.parse(await textOf(result.blob)) as BackupFile;
    expect(file.entries[0]?.photos).toEqual([]);
    const missing = file.photos.find((p) => p.id === first?.id);
    expect(missing?.data).toBeNull();

    const backup = await validateBackup(JSON.stringify(file));
    await wipe();
    await restoreReplace(backup);
    expect(await getPhotoImage(first?.id as string)).toBeUndefined();
    expect((await db.photos.get(first?.id as string))?.thumbnail).toBeInstanceOf(Blob);
  });

  it('reports export progress for each photograph', async () => {
    await seedDiary();
    const progress: number[] = [];
    await createBackup((p) => progress.push(p.photosDone));
    expect(progress).toEqual([1, 2, 3]);
  });
});

describe('validation and corruption', () => {
  let file: BackupFile;
  beforeEach(async () => {
    await seedDiary();
    file = await backupJson();
  });

  it('accepts its own backups and summarises them', async () => {
    const backup = await validateBackup(JSON.stringify(file));
    expect(backup.counts).toEqual({ entries: 3, photos: 3, specialMemories: 1 });
    expect(backup).toMatchObject({ firstDate: '2026-03-01', lastDate: '2026-07-04', formatVersion: 1 });
    expect(backup.photoBytes).toBe(15_000);
  });

  it('rejects malformed and truncated JSON', async () => {
    await expectRejected('{"app":"memoirium",', 'not-json');
    const text = JSON.stringify(file);
    await expectRejected(text.slice(0, Math.floor(text.length * 0.7)), 'not-json');
  });

  it('rejects files that are not MEMOIRIUM backups', async () => {
    await expectRejected(JSON.stringify({ hello: 'world' }), 'not-memoirium');
    await expectRejected(JSON.stringify([1, 2, 3]), 'not-memoirium');
    await expectRejected(JSON.stringify({ ...file, app: 'other-diary' }), 'not-memoirium');
  });

  it('rejects unsupported format versions', async () => {
    const newer = await expectRejected(JSON.stringify({ ...file, formatVersion: 2 }), 'unsupported-version');
    expect(newer.message).toMatch(/newer/);
    await expectRejected(JSON.stringify({ ...file, formatVersion: '1' }), 'unsupported-version');
  });

  it('rejects missing required fields', async () => {
    for (const key of ['entries', 'photos', 'settings', 'integrity', 'exportedAt', 'counts'] as const) {
      const copy = { ...file } as Record<string, unknown>;
      delete copy[key];
      await expectRejected(JSON.stringify(copy), 'invalid');
    }
  });

  it('rejects invalid entries: dates, moods, inks, titles, timestamps, duplicates', async () => {
    const cases: ((f: BackupFile) => void)[] = [
      (f) => (f.entries[0]!.date = '2026-02-30'),
      (f) => (f.entries[0]!.date = '1 March 2026'),
      (f) => ((f.entries[0] as { mood: string }).mood = 'ecstatic'),
      (f) => ((f.entries[0] as { inkColor: string }).inkColor = 'gold'),
      (f) => (f.entries[1]!.specialTitle = 'x'.repeat(61)),
      (f) => ((f.entries[0] as { isSpecialMemory: unknown }).isSpecialMemory = 'yes'),
      (f) => ((f.entries[0] as { content: unknown }).content = 42),
      (f) => (f.entries[0]!.createdAt = 'yesterday'),
      (f) => (f.entries[0]!.date = '2026-06-15'), // two entries for one date
      (f) => (f.entries[0]!.id = f.entries[1]!.id), // duplicate entry id
    ];
    for (const change of cases) {
      const copy = structuredClone(file);
      change(copy);
      await expectRejected(await resign(copy), 'invalid');
    }
  });

  it('rejects inconsistent photographs: duplicates, missing, unowned, bad metadata', async () => {
    const cases: ((f: BackupFile) => void)[] = [
      (f) => f.photos.push(structuredClone(f.photos[0]!)), // duplicate attachment id
      (f) => f.photos.pop(), // listed by an entry but absent
      (f) => (f.entries[1]!.photos = []), // photographs that belong to no entry
      (f) => (f.photos[0]!.date = '2026-03-01'), // wrong day
      (f) => (f.photos[0]!.type = 'image/tiff'),
      (f) => (f.photos[0]!.width = 0),
      (f) => (f.photos[0]!.sha256 = 'abc'),
      (f) => ((f.photos[0] as { data: unknown }).data = 12),
      (f) => ((f.photos[0] as { thumbnail: unknown }).thumbnail = null),
      (f) => (f.counts.photos = 7),
    ];
    for (const change of cases) {
      const copy = structuredClone(file);
      change(copy);
      if (change === cases[0]) copy.counts.photos = copy.photos.length;
      if (change === cases[1]) copy.counts.photos = copy.photos.length;
      await expectRejected(await resign(copy), 'invalid');
    }
  });

  it('rejects invalid preference values but ignores unknown preferences', async () => {
    const bad = structuredClone(file);
    (bad.settings as Record<string, unknown>).effectsVolume = 7;
    await expectRejected(await resign(bad), 'invalid');
    const unknown = structuredClone(file);
    (unknown.settings as Record<string, unknown>).somethingFromTheFuture = true;
    (unknown.settings as Record<string, unknown>).lock = { enabled: false };
    const backup = await validateBackup(await resign(unknown));
    expect(backup.settings).not.toHaveProperty('somethingFromTheFuture');
    expect(backup.settings).not.toHaveProperty('lock');
  });

  it('detects any change to the writing through the checksum', async () => {
    const copy = structuredClone(file);
    copy.entries[0]!.content = 'First spring walk!';
    const error = await expectRejected(JSON.stringify(copy), 'damaged');
    expect(error.message).toMatch(/checksum/);
    const settings = structuredClone(file);
    settings.settings.atmosphere = 'morning';
    await expectRejected(JSON.stringify(settings), 'damaged');
  });

  it('detects damaged photograph data: Base64, length, checksum, signature, missing payload', async () => {
    const flip = (data: string) => (data[10] === 'A' ? `${data.slice(0, 10)}B${data.slice(11)}` : `${data.slice(0, 10)}A${data.slice(11)}`);
    const cases: ((f: BackupFile) => void)[] = [
      (f) => (f.photos[0]!.data = flip(f.photos[0]!.data as string)),
      (f) => (f.photos[0]!.data = `${(f.photos[0]!.data as string).slice(0, -8)}`),
      (f) => (f.photos[0]!.data = `${(f.photos[0]!.data as string).slice(0, 20)}!!${(f.photos[0]!.data as string).slice(22)}`),
      (f) => (f.photos[1]!.thumbnail.data = flip(f.photos[1]!.thumbnail.data)),
    ];
    for (const change of cases) {
      const copy = structuredClone(file);
      change(copy);
      await expectRejected(JSON.stringify(copy), 'damaged');
    }
    // A payload removed altogether changes the manifest.
    const removed = structuredClone(file);
    removed.photos[0]!.data = null;
    await expectRejected(JSON.stringify(removed), 'damaged');
    // Bytes that are not the declared image, even with consistent checksums.
    const disguised = structuredClone(file);
    const fake = new TextEncoder().encode('<script>not an image</script>');
    disguised.photos[0]!.data = bytesToBase64(fake);
    disguised.photos[0]!.size = fake.length;
    disguised.photos[0]!.sha256 = await sha256Hex(fake);
    await expectRejected(await resign(disguised), 'damaged');
    const mislabelled = structuredClone(file);
    mislabelled.photos[0]!.type = 'image/png'; // the bytes are a JPEG
    await expectRejected(await resign(mislabelled), 'damaged');
  });

  it('refuses empty and oversized files before reading them', async () => {
    await expect(readBackupFile(new Blob([]))).rejects.toMatchObject({ code: 'unreadable' });
    const huge = { size: APP_CONFIG.backup.maxFileBytes + 1, text: () => Promise.resolve('') } as unknown as Blob;
    await expect(readBackupFile(huge)).rejects.toMatchObject({ code: 'too-large' });
    expect(await readBackupFile(new Blob([JSON.stringify(file)]))).toBe(JSON.stringify(file));
  });

  it('never changes the diary while validating', async () => {
    const before = await listAllEntries();
    await validateBackup(JSON.stringify(file)).catch(() => undefined);
    const copy = structuredClone(file);
    copy.entries[0]!.content = 'changed';
    await validateBackup(JSON.stringify(copy)).catch(() => undefined);
    expect(await listAllEntries()).toEqual(before);
  });
});

describe('replace', () => {
  async function exported(): Promise<ValidatedBackup> {
    await seedDiary();
    const text = await backupText();
    await wipe();
    return validateBackup(text);
  }

  it('restores entries, photographs (byte for byte) and preferences into an empty diary', async () => {
    await seedDiary();
    const entriesBefore = await listAllEntries();
    const photosBefore = [...(await listPhotosByDates(['2026-06-15', '2026-07-04'])).values()].flat();
    const originals = new Map<string, Uint8Array>();
    for (const p of photosBefore) originals.set(p.id, await bytesOf((await getPhotoImage(p.id)) as Blob));
    const text = await backupText();
    await wipe();

    const report = await restoreReplace(await validateBackup(text));
    expect(report).toMatchObject({ mode: 'replace', entriesAdded: 3, photosAdded: 3, preferencesRestored: true });
    expect(await listAllEntries()).toEqual(entriesBefore);
    for (const p of photosBefore) {
      expect(await bytesOf((await getPhotoImage(p.id)) as Blob)).toEqual(originals.get(p.id));
      expect((await getPhotoImage(p.id))?.type).toBe(p.type);
      expect(await bytesOf(asBlob((await db.photos.get(p.id))!.thumbnail)!)).toEqual(await bytesOf(asBlob(p.thumbnail)!));
    }
    expect(await getAllSettings()).toMatchObject({ atmosphere: 'evening', ambientSound: 'fireplace', effectsVolume: 0.3, lastVisitedDate: '2026-06-15' });
  });

  it('replaces everything that was in the diary', async () => {
    const backup = await exported();
    await createEntry('2025-01-01', { content: 'Only in this browser.' });
    await addPhoto('2025-01-01', photo(99), 'classic-black');
    await restoreReplace(backup);
    expect(await getEntryByDate('2025-01-01')).toBeUndefined();
    expect(await db.photos.where('date').equals('2025-01-01').count()).toBe(0);
    expect(await db.photoBlobs.count()).toBe(3);
    expect(await db.entries.count()).toBe(3);
  });

  it('keeps this installation’s PIN, attempt count and backup status', async () => {
    const backup = await exported();
    await enableLock('1357');
    await updateSettings({ lockAttempts: { failures: 2, lockedUntil: null }, lastBackupAt: '2026-12-01T10:00:00.000Z', backupReminder: 'weekly' });
    const lock = await getSetting('lock');
    await restoreReplace(backup);
    expect(await getSetting('lock')).toEqual(lock);
    expect(await getSetting('lockAttempts')).toEqual({ failures: 2, lockedUntil: null });
    expect(await getSetting('lastBackupAt')).toBe('2026-12-01T10:00:00.000Z');
    expect(await checkPin('1357')).toEqual({ ok: true });
  });

  it('leaves the diary exactly as it was when writing fails part-way (e.g. out of space)', async () => {
    const backup = await exported();
    await createEntry('2025-01-01', { content: 'Must survive.' });
    await addPhoto('2025-01-01', photo(99), 'classic-black');
    await updateSettings({ atmosphere: 'morning' });
    const before = { entries: await listAllEntries(), photos: await db.photos.toArray(), blobs: await db.photoBlobs.count(), settings: await getAllSettings() };

    vi.spyOn(db.photoBlobs, 'bulkAdd').mockRejectedValueOnce(new DOMException('The quota has been exceeded.', 'QuotaExceededError'));
    const error = await restoreReplace(backup).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RestoreError);
    expect((error as Error).message).toMatch(/not enough storage space.*Nothing was changed/);

    expect(await listAllEntries()).toEqual(before.entries);
    expect((await db.photos.toArray()).map((p) => p.id)).toEqual(before.photos.map((p) => p.id));
    expect(await db.photoBlobs.count()).toBe(before.blobs);
    expect(await getAllSettings()).toEqual(before.settings);
  });
});

describe('merge', () => {
  let backup: ValidatedBackup;
  let exportedAt: string;
  beforeEach(async () => {
    await seedDiary();
    const text = await backupText();
    exportedAt = (JSON.parse(text) as BackupFile).exportedAt;
    backup = await validateBackup(text);
    await wipe();
  });

  it('adds every day into an empty diary without touching preferences', async () => {
    await updateSettings({ atmosphere: 'morning' });
    const report = await restoreMerge(backup, 'keep-existing');
    expect(report).toMatchObject({ entriesAdded: 3, photosAdded: 3, preferencesRestored: false });
    expect(await getSetting('atmosphere')).toBe('morning');
    expect((await getEntryByDate('2026-06-15'))?.photos).toHaveLength(2);
  });

  it('plans the merge: new days, identical days, conflicts and duplicate photographs', async () => {
    await restoreMerge(backup, 'keep-existing');
    await saveEntry('2026-03-01', { content: 'Rewritten here.' });
    await createEntry('2027-01-01', { content: 'Later.' });
    const plan = await planImport(backup);
    expect(plan).toEqual({
      current: { entries: 4, photos: 3 },
      newDates: [],
      identicalDates: ['2026-06-15', '2026-07-04'],
      conflictDates: ['2026-03-01'],
      duplicatePhotos: 3,
    });
  });

  it('merging the same backup twice adds nothing the second time', async () => {
    await restoreMerge(backup, 'keep-both');
    const entries = await listAllEntries();
    const report = await restoreMerge(backup, 'keep-both');
    expect(report).toMatchObject({ entriesAdded: 0, entriesIdentical: 3, photosAdded: 0, photosAlreadyPresent: 3 });
    expect(await listAllEntries()).toEqual(entries);
    expect(await db.photos.count()).toBe(3);
  });

  describe('conflicting days', () => {
    beforeEach(async () => {
      await createEntry('2026-03-01', { content: 'My own version of the day.', mood: 'tired', inkColor: 'dark-brown' });
      await addPhoto('2026-03-01', photo(50), 'dark-brown');
    });

    it('keep-existing leaves the page and its photographs untouched', async () => {
      const mine = await getEntryByDate('2026-03-01');
      const report = await restoreMerge(backup, 'keep-existing');
      expect(report).toMatchObject({ conflictsKept: 1, entriesAdded: 2 });
      expect(await getEntryByDate('2026-03-01')).toEqual(mine);
    });

    it('use-backup takes the backup’s writing but keeps every photograph', async () => {
      const mine = (await getEntryByDate('2026-03-01'))!;
      const report = await restoreMerge(backup, 'use-backup');
      expect(report.conflictsReplaced).toBe(1);
      const merged = (await getEntryByDate('2026-03-01'))!;
      expect(merged).toMatchObject({ id: mine.id, content: 'First spring walk.', mood: 'happy', inkColor: 'royal-blue', photos: mine.photos, createdAt: mine.createdAt });
      expect(await db.photos.where('date').equals('2026-03-01').count()).toBe(1);
    });

    it('keep-both keeps both writings, clearly separated, and never loses either', async () => {
      await restoreMerge(backup, 'keep-both');
      const merged = (await getEntryByDate('2026-03-01'))!;
      expect(merged.content).toBe(`My own version of the day.\n\n${combineLabel(exportedAt)}\nFirst spring walk.`);
      expect(merged).toMatchObject({ mood: 'tired', inkColor: 'dark-brown' });
      expect(merged.photos).toHaveLength(1);
    });
  });

  it('keep-both carries a special mark and title from either side', async () => {
    await createEntry('2026-06-15', { content: 'A quieter note.' });
    await restoreMerge(backup, 'keep-both');
    const merged = (await getEntryByDate('2026-06-15'))!;
    expect(merged).toMatchObject({ isSpecialMemory: true, specialTitle: "Grandmother's 90th" });
    expect(merged.content).toContain('A quieter note.');
    expect(merged.content).toContain('Grandmother turned 90.');
    expect(merged.photos).toHaveLength(2);
  });

  it('gives new ids to photographs and entries whose ids are already used here', async () => {
    const clashPhoto = backup.photos[0]!.record.id;
    const clashEntry = backup.entries[0]!.id;
    await db.entries.add({ ...(backup.entries[0]!), id: clashEntry, date: '2020-01-01', photos: [clashPhoto] });
    await db.photos.add({ ...backup.photos[2]!.record, id: clashPhoto, date: '2020-01-01' });
    const report = await restoreMerge(backup, 'keep-existing');
    expect(report.idsRenamed).toBe(2);
    expect(await db.entries.count()).toBe(4);
    const june = (await getEntryByDate('2026-06-15'))!;
    expect(june.photos).toHaveLength(2);
    expect(june.photos).not.toContain(clashPhoto);
    for (const id of june.photos) expect(await getPhotoImage(id)).toBeInstanceOf(Blob);
    expect((await getEntryByDate('2020-01-01'))?.photos).toEqual([clashPhoto]);
  });

  it('rolls back completely if writing fails part-way', async () => {
    await createEntry('2026-03-01', { content: 'Mine.' });
    const before = await listAllEntries();
    vi.spyOn(db.photoBlobs, 'add').mockRejectedValueOnce(new Error('disk error'));
    await expect(restoreMerge(backup, 'use-backup')).rejects.toThrow(/Nothing was changed/);
    expect(await listAllEntries()).toEqual(before);
    expect(await db.photos.count()).toBe(0);
    expect(await db.photoBlobs.count()).toBe(0);
  });

  it('never changes the PIN', async () => {
    await enableLock('2468');
    const lock = await getSetting('lock');
    await restoreMerge(backup, 'use-backup');
    expect(await getSetting('lock')).toEqual(lock);
  });
});

describe('backup reminders and status', () => {
  const DAY = 86_400_000;
  const now = Date.parse('2026-12-21T12:00:00Z');
  const base = { backupReminder: 'monthly' as const, lastBackupAt: null, backupReminderSnoozedUntil: null };

  it('is never due for an empty diary or with reminders off', () => {
    expect(isBackupDue(base, null, now)).toBe(false);
    expect(isBackupDue({ ...base, backupReminder: 'off' }, '2020-01-01T00:00:00Z', now)).toBe(false);
  });

  it('measures from the last backup file, or from the first entry if none was made', () => {
    const first = new Date(now - 40 * DAY).toISOString();
    expect(isBackupDue(base, first, now)).toBe(true);
    expect(isBackupDue({ ...base, lastBackupAt: new Date(now - 10 * DAY).toISOString() }, first, now)).toBe(false);
    expect(isBackupDue({ ...base, backupReminder: 'weekly', lastBackupAt: new Date(now - 10 * DAY).toISOString() }, first, now)).toBe(true);
    expect(isBackupDue({ ...base, backupReminder: 'quarterly', lastBackupAt: new Date(now - 60 * DAY).toISOString() }, first, now)).toBe(false);
    expect(isBackupDue({ ...base, backupReminder: 'quarterly', lastBackupAt: new Date(now - 92 * DAY).toISOString() }, first, now)).toBe(true);
    expect(isBackupDue(base, new Date(now - 5 * DAY).toISOString(), now)).toBe(false);
  });

  it('stays quiet after being dismissed, until the snooze ends', () => {
    const first = new Date(now - 40 * DAY).toISOString();
    const snoozed = { ...base, backupReminderSnoozedUntil: new Date(now + DAY).toISOString() };
    expect(shouldRemind(snoozed, first, now)).toBe(false);
    expect(shouldRemind(snoozed, first, now + 2 * DAY)).toBe(true);
  });

  it('records a finished backup and clears the snooze; dismissing snoozes for a week', async () => {
    await snoozeReminder(now);
    expect(await getSetting('backupReminderSnoozedUntil')).toBe(new Date(now + 7 * DAY).toISOString());
    await recordBackup('2026-12-21T12:00:00.000Z');
    expect(await getSetting('lastBackupAt')).toBe('2026-12-21T12:00:00.000Z');
    expect(await getSetting('backupReminderSnoozedUntil')).toBeNull();
  });

  it('making a backup does not by itself record one', async () => {
    await seedDiary();
    await createBackup();
    expect(await getSetting('lastBackupAt')).toBeNull();
  });

  it('finds when the diary was first written in', async () => {
    expect(await firstWrittenAt()).toBeNull();
    await seedDiary();
    const earliest = (await listAllEntries()).map((e) => e.createdAt).sort()[0];
    expect(await firstWrittenAt()).toBe(earliest);
  });

  it('defaults to a monthly reminder with no backup recorded', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ backupReminder: 'monthly', lastBackupAt: null, backupReminderSnoozedUntil: null });
  });
});

describe('browsers that cannot store Blobs in IndexedDB', () => {
  it('detects Blob support by probing once, leaving nothing behind', async () => {
    setBlobStorageForTesting(null);
    expect(await canStoreBlobs()).toBe(true);
    expect(await db.settings.count()).toBe(0);
  });

  it('stores photographs as bytes and reads them back as the same images', async () => {
    setBlobStorageForTesting(false);
    await createEntry('2026-06-15', { content: 'Bytes.' });
    const record = await addPhoto('2026-06-15', photo(7, 'image/png'), 'classic-black');
    const row = await db.photoBlobs.get(record.id);
    expect(row?.blob).not.toBeInstanceOf(Blob);
    expect((await db.photos.get(record.id))?.thumbnail).not.toBeInstanceOf(Blob);
    const image = (await getPhotoImage(record.id))!;
    expect(image.type).toBe('image/png');
    expect(await bytesOf(image)).toEqual(imageBytes('image/png', 5000, 7));
    const listed = (await listPhotosByDates(['2026-06-15'])).get('2026-06-15')![0]!;
    expect(await bytesOf(asBlob(listed.thumbnail)!)).toEqual(imageBytes('image/webp', 300, 1007));
  });

  it('backs up and restores between the two storage forms without changing a byte', async () => {
    setBlobStorageForTesting(false);
    await seedDiary();
    const text = await backupText();
    await wipe();
    setBlobStorageForTesting(true);
    await restoreReplace(await validateBackup(text));
    const ids = (await getEntryByDate('2026-06-15'))!.photos;
    expect((await db.photoBlobs.get(ids[0]!))?.blob).toBeInstanceOf(Blob);
    const again = await backupText();
    await wipe();
    setBlobStorageForTesting(false);
    await restoreMerge(await validateBackup(again), 'keep-existing');
    expect((await db.photoBlobs.get(ids[0]!))?.blob).not.toBeInstanceOf(Blob);
    expect(await bytesOf((await getPhotoImage(ids[0]!))!)).toEqual(imageBytes('image/jpeg', 5000, 1));
    expect(JSON.parse(await backupText()).photos.map((p: { sha256: string }) => p.sha256)).toEqual(JSON.parse(text).photos.map((p: { sha256: string }) => p.sha256));
  });
});
