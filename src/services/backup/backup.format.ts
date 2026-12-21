import type { InkColor } from '@/types/diary.types';
import type { Mood } from '@/types/mood.types';
import type { AmbientSound, AtmospherePreference, BackupReminder } from '@/types/settings.types';

/**
 * The MEMOIRIUM backup file, format version 1.
 *
 * A single JSON document (UTF-8, `.json`). Members, in the order they are written:
 *
 *   app            "memoirium"                       identifies the file
 *   kind           "diary-backup"
 *   formatVersion  1                                 this layout; readers refuse versions they do not know
 *   exportedAt     ISO-8601 time the snapshot was taken
 *   appVersion     MEMOIRIUM version that wrote it (informative)
 *   schemaVersion  IndexedDB schema version at export (informative)
 *   counts         { entries, photos, specialMemories }
 *   settings       BackupSettings (preferences only; never the PIN, its hash or salt)
 *   entries        BackupEntry[]  (one per date)
 *   photos         BackupPhoto[]  (original image + thumbnail, Base64)
 *   integrity      { algorithm: "SHA-256", manifest: hex }
 *
 * Integrity: each image's bytes are hashed (`sha256`, and `thumbnail.sha256`). `integrity.manifest`
 * is the SHA-256 of the canonical JSON (see `canonicalJson`) of the manifest
 *   { app, kind, formatVersion, exportedAt, appVersion, schemaVersion, counts, settings, entries,
 *     photos: photos without their `thumbnail.data`, and without `data` unless it is null }
 * so every member is covered: the Base64 payloads through their per-image hashes, everything
 * else through the manifest hash. These are checksums against accidental damage (truncated
 * downloads, editing slips, disk errors). They are not a signature: anyone can recompute them,
 * so they do not prove who made a file. The file is not encrypted.
 */

export const BACKUP_APP_ID = 'memoirium';
export const BACKUP_KIND = 'diary-backup';
export const BACKUP_FORMAT_VERSION = 1;
export const HASH_ALGORITHM = 'SHA-256';

export interface BackupCounts {
  entries: number;
  photos: number;
  specialMemories: number;
}

/** Preferences carried by a backup. Lock settings, attempt counts and backup status stay local. */
export interface BackupSettings {
  lastVisitedDate?: string | null;
  soundEffectsEnabled?: boolean;
  effectsVolume?: number;
  penSoundEnabled?: boolean;
  ambientAudioEnabled?: boolean;
  ambientSound?: AmbientSound;
  ambientVolume?: number;
  selectedInkColor?: InkColor;
  atmosphere?: AtmospherePreference;
  reducedMotion?: boolean;
  backupReminder?: BackupReminder;
}

export const BACKUP_SETTING_KEYS = [
  'lastVisitedDate',
  'soundEffectsEnabled',
  'effectsVolume',
  'penSoundEnabled',
  'ambientAudioEnabled',
  'ambientSound',
  'ambientVolume',
  'selectedInkColor',
  'atmosphere',
  'reducedMotion',
  'backupReminder',
] as const satisfies readonly (keyof BackupSettings)[];

export interface BackupEntry {
  id: string;
  date: string;
  content: string;
  mood: Mood | null;
  inkColor: InkColor;
  isSpecialMemory: boolean;
  specialTitle: string | null;
  /** Ids of this day's photographs, in order; each is in `photos` with the same `date`. */
  photos: string[];
  createdAt: string;
  updatedAt: string;
}

export interface BackupImage {
  type: string;
  size: number;
  sha256: string;
  /** Base64 (RFC 4648, with padding) of the image bytes. */
  data: string;
}

export interface BackupPhoto {
  id: string;
  date: string;
  /** MIME type of the original. */
  type: string;
  width: number;
  height: number;
  /** Bytes of the original. */
  size: number;
  createdAt: string;
  /** SHA-256 (hex) of the original's bytes. */
  sha256: string;
  /**
   * Base64 of the original image, or null if the original was already missing from this browser
   * when the backup was made (the thumbnail then stands in, as it does in the diary).
   */
  data: string | null;
  thumbnail: BackupImage;
}

export interface BackupFile {
  app: typeof BACKUP_APP_ID;
  kind: typeof BACKUP_KIND;
  formatVersion: number;
  exportedAt: string;
  appVersion: string;
  schemaVersion: number;
  counts: BackupCounts;
  settings: BackupSettings;
  entries: BackupEntry[];
  photos: BackupPhoto[];
  integrity: { algorithm: typeof HASH_ALGORITHM; manifest: string };
}

/** The part of a backup covered by `integrity.manifest` (no Base64 payloads). */
export function manifestOf(file: Omit<BackupFile, 'integrity'>): unknown {
  return {
    app: file.app,
    kind: file.kind,
    formatVersion: file.formatVersion,
    exportedAt: file.exportedAt,
    appVersion: file.appVersion,
    schemaVersion: file.schemaVersion,
    counts: file.counts,
    settings: file.settings,
    entries: file.entries,
    // A payload is left out (it is covered by its sha256), but a missing original stays `null`,
    // so a payload that went missing cannot pass for an original that was never there.
    photos: file.photos.map((photo) => ({
      ...photo,
      data: photo.data === null ? null : undefined,
      thumbnail: { ...photo.thumbnail, data: undefined },
    })),
  };
}

/**
 * Canonical JSON: object keys sorted by UTF-16 code unit order, members whose value is
 * `undefined` left out, no whitespace, strings and numbers as `JSON.stringify` writes them.
 * Arrays keep their order. Equal data always gives the same text, whatever order it was built in.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) throw new TypeError('Not a finite number.');
    return JSON.stringify(value) ?? 'null';
  }
  if (Array.isArray(value)) return `[${value.map((item) => (item === undefined ? 'null' : canonicalJson(item))).join(',')}]`;
  const record = value as Record<string, unknown>;
  const members = Object.keys(record)
    .sort()
    .filter((key) => record[key] !== undefined)
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`);
  return `{${members.join(',')}}`;
}

export async function sha256Hex(data: BufferSource | string): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('Web Crypto is not available (the page must be served over https or from localhost).');
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const digest = await crypto.subtle.digest(HASH_ALGORITHM, bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

type Base64Native = { toBase64?: () => string };
type Base64Static = { fromBase64?: (text: string) => Uint8Array };

/** Base64 (standard alphabet, padded). Uses the native encoder where the browser has one. */
export function bytesToBase64(bytes: Uint8Array): string {
  const native = (bytes as Uint8Array & Base64Native).toBase64;
  if (typeof native === 'function') return native.call(bytes);
  // Chunks of a multiple of 3 bytes encode independently, so the pieces join without padding.
  const chunk = 3 * 8192;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunk) {
    parts.push(btoa(String.fromCharCode(...bytes.subarray(i, i + chunk))));
  }
  return parts.join('');
}

const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

/** Strict Base64 decoding: anything other than well-formed, padded Base64 returns null. */
export function base64ToBytes(text: string): Uint8Array | null {
  if (typeof text !== 'string' || !BASE64.test(text)) return null;
  const native = (Uint8Array as unknown as Base64Static).fromBase64;
  try {
    if (typeof native === 'function') return native(text);
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

/** The image format the bytes actually are, from their signature, or null if not one we keep. */
export function sniffImageType(bytes: Uint8Array): string | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 8 && ascii(0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (bytes.length >= 6 && (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a')) return 'image/gif';
  if (bytes.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  if (bytes.length >= 12 && ascii(4, 8) === 'ftyp' && /avi[fs]/.test(ascii(8, Math.min(bytes.length, 64)))) return 'image/avif';
  return null;
}

export const backupFileName = (date: string): string => `memoirium-backup-${date}.json`;
