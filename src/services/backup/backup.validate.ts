import { APP_CONFIG } from '@/app/app.config';
import { SUPPORTED_PHOTO_TYPES } from '@/services/photos/photo.service';
import { SPECIAL_TITLE_MAX, type DiaryEntry, type PhotoRecord } from '@/types/diary.types';
import { AMBIENT_SOUNDS, BACKUP_REMINDERS } from '@/types/settings.types';
import { isValidDiaryDate } from '@/utils/date.utils';
import { isInkColor, isMood } from '@/utils/validation.utils';
import {
  BACKUP_APP_ID,
  BACKUP_FORMAT_VERSION,
  BACKUP_KIND,
  BACKUP_SETTING_KEYS,
  HASH_ALGORITHM,
  base64ToBytes,
  canonicalJson,
  manifestOf,
  sha256Hex,
  sniffImageType,
  type BackupCounts,
  type BackupFile,
  type BackupImage,
  type BackupPhoto,
  type BackupSettings,
} from './backup.format';

export type BackupErrorCode =
  | 'too-large'
  | 'unreadable'
  | 'not-json'
  | 'not-memoirium'
  | 'unsupported-version'
  | 'invalid'
  | 'damaged'
  | 'no-crypto';

/** A backup that cannot be restored. `message` is for the reader; `details` for diagnosis. */
export class BackupError extends Error {
  constructor(
    readonly code: BackupErrorCode,
    message: string,
    readonly details: readonly string[] = [],
  ) {
    super(message);
    this.name = 'BackupError';
  }
}

export interface RestoredPhoto {
  record: PhotoRecord;
  /** The original image, or null if the backup holds only the thumbnail. */
  original: Blob | null;
  /** SHA-256 of the original (or of the thumbnail when there is no original). */
  sha256: string;
}

/** A backup that passed every check, decoded and ready to be written. Nothing here is partial. */
export interface ValidatedBackup {
  exportedAt: string;
  formatVersion: number;
  appVersion: string;
  schemaVersion: number;
  counts: BackupCounts;
  settings: BackupSettings;
  entries: DiaryEntry[];
  photos: RestoredPhoto[];
  /** Bytes of original images (as stored), for the preview. */
  photoBytes: number;
  firstDate: string | null;
  lastDate: string | null;
}

export interface ValidateProgress {
  stage: 'reading' | 'checking' | 'photos';
  done: number;
  total: number;
}

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const HEX64 = /^[0-9a-f]{64}$/;
const MAX_ID = 128;
const MAX_DIMENSION = 50_000;
const MAX_PROBLEMS = 8;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isIsoTime = (value: unknown): value is string => typeof value === 'string' && ISO_TIME.test(value) && !Number.isNaN(Date.parse(value));
const isId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= MAX_ID;
const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;
const isUnit = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 1;

const SETTING_CHECKS: Record<(typeof BACKUP_SETTING_KEYS)[number], (value: unknown) => boolean> = {
  lastVisitedDate: (v) => v === null || (typeof v === 'string' && isValidDiaryDate(v)),
  soundEffectsEnabled: (v) => typeof v === 'boolean',
  effectsVolume: isUnit,
  penSoundEnabled: (v) => typeof v === 'boolean',
  ambientAudioEnabled: (v) => typeof v === 'boolean',
  ambientSound: (v) => (AMBIENT_SOUNDS as readonly unknown[]).includes(v),
  ambientVolume: isUnit,
  selectedInkColor: isInkColor,
  atmosphere: (v) => v === 'auto' || ['morning', 'afternoon', 'evening', 'night'].includes(v as string),
  reducedMotion: (v) => typeof v === 'boolean',
  backupReminder: (v) => (BACKUP_REMINDERS as readonly unknown[]).includes(v),
};

/** Reads a chosen file as text, refusing files too large to be a backup this browser can read. */
export async function readBackupFile(file: Blob): Promise<string> {
  if (file.size > APP_CONFIG.backup.maxFileBytes) {
    throw new BackupError('too-large', `This file is ${formatMb(file.size)}. Backups up to ${formatMb(APP_CONFIG.backup.maxFileBytes)} can be restored.`);
  }
  if (file.size === 0) throw new BackupError('unreadable', 'This file is empty.');
  try {
    return await file.text();
  } catch (error) {
    throw new BackupError('unreadable', 'The file could not be read.', [String(error)]);
  }
}

/** A size for people: KB, MB or GB. */
export function formatMb(bytes: number): string {
  const MB = 1024 * 1024;
  if (bytes < MB) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * MB) return `${(bytes / MB).toFixed(1)} MB`;
  return `${(bytes / (1024 * MB)).toFixed(1)} GB`;
}

/**
 * Checks a backup completely before anything is written: JSON syntax, identity and version,
 * every field of every entry, photograph and preference, duplicates and cross-references, the
 * manifest checksum, and every image (Base64, size, SHA-256 and actual file signature).
 * Throws a BackupError describing what is wrong; never returns a partly valid backup.
 */
export async function validateBackup(text: string, onProgress?: (progress: ValidateProgress) => void): Promise<ValidatedBackup> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new BackupError(
      'not-json',
      'This is not a MEMOIRIUM backup: the file is not valid JSON. It may be incomplete (for example an interrupted download).',
      [String(error)],
    );
  }
  if (!isRecord(parsed) || parsed.app !== BACKUP_APP_ID || parsed.kind !== BACKUP_KIND) {
    throw new BackupError('not-memoirium', 'This file is not a MEMOIRIUM backup.');
  }
  if (parsed.formatVersion !== BACKUP_FORMAT_VERSION) {
    throw new BackupError(
      'unsupported-version',
      typeof parsed.formatVersion === 'number' && parsed.formatVersion > BACKUP_FORMAT_VERSION
        ? `This backup was made by a newer MEMOIRIUM (format ${parsed.formatVersion}). This version reads format ${BACKUP_FORMAT_VERSION}.`
        : 'This backup uses a format this version of MEMOIRIUM does not know.',
    );
  }

  onProgress?.({ stage: 'checking', done: 0, total: 1 });
  const problems: string[] = [];
  const problem = (message: string) => {
    if (problems.length < MAX_PROBLEMS) problems.push(message);
    else if (problems.length === MAX_PROBLEMS) problems.push('…and more.');
  };

  const file = parsed as unknown as BackupFile;
  if (!isIsoTime(file.exportedAt)) problem('The backup time is missing or malformed.');
  if (typeof file.appVersion !== 'string' || file.appVersion.length > 40) problem('The MEMOIRIUM version is missing.');
  if (!isCount(file.schemaVersion)) problem('The database version is missing.');
  if (!isRecord(file.counts) || !isCount(file.counts.entries) || !isCount(file.counts.photos) || !isCount(file.counts.specialMemories)) {
    problem('The summary of the backup is missing.');
  }
  if (!isRecord(file.integrity) || file.integrity.algorithm !== HASH_ALGORITHM || !HEX64.test(String(file.integrity.manifest))) {
    problem('The checksum is missing.');
  }
  if (!isRecord(file.settings)) problem('The preferences are missing.');
  if (!Array.isArray(file.entries)) problem('The diary entries are missing.');
  if (!Array.isArray(file.photos)) problem('The photographs are missing.');
  if (problems.length) throw invalid(problems);

  if (file.entries.length > APP_CONFIG.backup.maxEntries || file.photos.length > APP_CONFIG.backup.maxPhotos) {
    throw new BackupError('too-large', 'This backup holds more entries or photographs than MEMOIRIUM can restore at once.');
  }

  // Preferences: only known keys are taken; each must hold a valid value.
  const settings: Record<string, unknown> = {};
  for (const key of BACKUP_SETTING_KEYS) {
    if (!(key in file.settings)) continue;
    const value = (file.settings as Record<string, unknown>)[key];
    if (SETTING_CHECKS[key](value)) settings[key] = value;
    else problem(`The preference "${key}" has an invalid value.`);
  }

  // Entries.
  const dates = new Set<string>();
  const entryIds = new Set<string>();
  const photoOwner = new Map<string, string>();
  const entries: DiaryEntry[] = [];
  file.entries.forEach((raw: unknown, index) => {
    const where = isRecord(raw) && typeof raw.date === 'string' ? `The entry for ${raw.date.slice(0, 10)}` : `Entry ${index + 1}`;
    if (!isRecord(raw)) return problem(`${where} is not an entry.`);
    if (!isId(raw.id)) problem(`${where} has no valid id.`);
    else if (entryIds.has(raw.id)) problem(`${where} repeats the id of another entry.`);
    else entryIds.add(raw.id);
    if (typeof raw.date !== 'string' || !isValidDiaryDate(raw.date)) problem(`${where} does not have a real calendar date.`);
    else if (dates.has(raw.date)) problem(`There are two entries for ${raw.date}.`);
    else dates.add(raw.date);
    if (typeof raw.content !== 'string') problem(`${where} has no text field.`);
    else if (raw.content.length > APP_CONFIG.backup.maxContentChars) problem(`${where} is longer than MEMOIRIUM can keep.`);
    if (raw.mood !== null && !isMood(raw.mood)) problem(`${where} has an unknown mood.`);
    if (!isInkColor(raw.inkColor)) problem(`${where} has an unknown ink.`);
    if (typeof raw.isSpecialMemory !== 'boolean') problem(`${where} does not say whether it is a special memory.`);
    if (raw.specialTitle !== null && (typeof raw.specialTitle !== 'string' || raw.specialTitle.length > SPECIAL_TITLE_MAX)) {
      problem(`${where} has an invalid special-memory title.`);
    }
    if (!isIsoTime(raw.createdAt) || !isIsoTime(raw.updatedAt)) problem(`${where} has malformed timestamps.`);
    if (!Array.isArray(raw.photos) || !raw.photos.every(isId)) problem(`${where} has an invalid list of photographs.`);
    else {
      for (const id of raw.photos as string[]) {
        if (photoOwner.has(id)) problem(`Photograph ${id} is listed twice.`);
        photoOwner.set(id, String(raw.date));
      }
    }
    entries.push({
      id: raw.id as string,
      date: raw.date as string,
      content: raw.content as string,
      mood: (raw.mood as DiaryEntry['mood']) ?? null,
      inkColor: raw.inkColor as DiaryEntry['inkColor'],
      photos: Array.isArray(raw.photos) ? [...(raw.photos as string[])] : [],
      isSpecialMemory: raw.isSpecialMemory === true,
      specialTitle: raw.isSpecialMemory === true && typeof raw.specialTitle === 'string' && raw.specialTitle.trim() ? raw.specialTitle : null,
      createdAt: raw.createdAt as string,
      updatedAt: raw.updatedAt as string,
    });
  });

  // Photographs: structure, and each belongs to exactly the entry of its date.
  const photoIds = new Set<string>();
  file.photos.forEach((raw: unknown, index) => {
    const where = isRecord(raw) && isId(raw.id) ? `Photograph ${raw.id}` : `Photograph ${index + 1}`;
    if (!isRecord(raw)) return problem(`${where} is not a photograph.`);
    if (!isId(raw.id)) problem(`${where} has no valid id.`);
    else if (photoIds.has(raw.id)) problem(`${where} appears twice.`);
    else photoIds.add(raw.id);
    if (typeof raw.date !== 'string' || !isValidDiaryDate(raw.date)) problem(`${where} does not have a real calendar date.`);
    else if (isId(raw.id) && photoOwner.get(raw.id) !== raw.date) problem(`${where} does not belong to the entry of its date.`);
    if (!(SUPPORTED_PHOTO_TYPES as readonly unknown[]).includes(raw.type)) problem(`${where} is not a supported image type.`);
    if (!isCount(raw.width) || !isCount(raw.height) || raw.width === 0 || raw.height === 0 || raw.width > MAX_DIMENSION || raw.height > MAX_DIMENSION) {
      problem(`${where} has invalid dimensions.`);
    }
    if (!isCount(raw.size) || raw.size === 0) problem(`${where} has an invalid size.`);
    if (!isIsoTime(raw.createdAt)) problem(`${where} has a malformed timestamp.`);
    if (!HEX64.test(String(raw.sha256))) problem(`${where} has no checksum.`);
    if (raw.data !== null && typeof raw.data !== 'string') problem(`${where} has no image data.`);
    if (!isImage(raw.thumbnail)) problem(`${where} has no valid small copy.`);
  });
  for (const id of photoOwner.keys()) if (!photoIds.has(id)) problem(`An entry lists photograph ${id}, which is not in the backup.`);

  const specialMemories = entries.filter((entry) => entry.isSpecialMemory).length;
  if (!problems.length && (file.counts.entries !== entries.length || file.counts.photos !== file.photos.length || file.counts.specialMemories !== specialMemories)) {
    problem('The summary does not match the contents: the backup is incomplete.');
  }
  if (problems.length) throw invalid(problems);

  // Checksum over everything except the image payloads (which are checked one by one below).
  let manifest: string;
  try {
    manifest = await sha256Hex(canonicalJson(manifestOf(file)));
  } catch (error) {
    throw new BackupError('no-crypto', 'This browser cannot check the backup (secure page features are unavailable).', [String(error)]);
  }
  if (manifest !== file.integrity.manifest) {
    throw new BackupError('damaged', 'This backup has been changed or damaged since it was made: its checksum does not match. Nothing was restored.');
  }

  // Images: decode, then check size, checksum and the actual file signature.
  const photos: RestoredPhoto[] = [];
  let photoBytes = 0;
  for (const [index, raw] of (file.photos as BackupPhoto[]).entries()) {
    onProgress?.({ stage: 'photos', done: index, total: file.photos.length });
    const thumbnail = await decodeImage(raw.thumbnail.data, raw.thumbnail, raw.thumbnail.type, `The small copy of the photograph from ${raw.date}`);
    let original: Blob | null = null;
    if (raw.data === null) {
      if (raw.sha256 !== raw.thumbnail.sha256) throw damaged(`The photograph from ${raw.date} is incomplete.`);
    } else {
      original = await decodeImage(raw.data, raw, raw.type, `The photograph from ${raw.date}`);
      photoBytes += original.size;
    }
    // Let go of the Base64 text as soon as it is decoded.
    raw.data = raw.data === null ? null : '';
    raw.thumbnail.data = '';
    photos.push({
      record: { id: raw.id, date: raw.date, thumbnail, type: raw.type, width: raw.width, height: raw.height, size: raw.size, createdAt: raw.createdAt },
      original,
      sha256: raw.sha256,
    });
    if (index % 8 === 7) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  onProgress?.({ stage: 'photos', done: file.photos.length, total: file.photos.length });

  const sortedDates = [...dates].sort();
  return {
    exportedAt: file.exportedAt,
    formatVersion: file.formatVersion,
    appVersion: file.appVersion,
    schemaVersion: file.schemaVersion,
    counts: { entries: entries.length, photos: photos.length, specialMemories },
    settings: settings as BackupSettings,
    entries,
    photos,
    photoBytes,
    firstDate: sortedDates[0] ?? null,
    lastDate: sortedDates.at(-1) ?? null,
  };
}

function isImage(value: unknown): value is BackupImage {
  return (
    isRecord(value) &&
    typeof value.type === 'string' &&
    isCount(value.size) &&
    (value.size as number) > 0 &&
    HEX64.test(String(value.sha256)) &&
    typeof value.data === 'string'
  );
}

async function decodeImage(data: string | null, meta: { size: number; sha256: string }, declaredType: string, what: string): Promise<Blob> {
  const bytes = data === null ? null : base64ToBytes(data);
  if (!bytes) throw damaged(`${what} is damaged (its data is not valid Base64).`);
  if (bytes.length !== meta.size) throw damaged(`${what} is incomplete.`);
  if ((await sha256Hex(bytes)) !== meta.sha256) throw damaged(`${what} is damaged (its checksum does not match).`);
  const actual = sniffImageType(bytes);
  if (!actual || actual !== declaredType) throw damaged(`${what} is not the image it claims to be.`);
  return new Blob([bytes], { type: declaredType });
}

const damaged = (message: string) => new BackupError('damaged', `${message} Nothing was restored.`);
const invalid = (problems: string[]) =>
  new BackupError('invalid', 'This backup cannot be restored because parts of it are missing or malformed. Nothing was changed.', problems);
