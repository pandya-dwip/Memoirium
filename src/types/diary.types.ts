import type { Mood } from './mood.types';

/** A calendar date normalized as `YYYY-MM-DD` (local time). */
export type DiaryDate = string;

/** Ink colours available for writing. Values are design-token names (`--color-ink-<id>`), not raw CSS. */
export const INK_COLORS = ['classic-black', 'royal-blue', 'dark-brown', 'vintage-red'] as const;
export type InkColor = (typeof INK_COLORS)[number];

/** Ink ids used before schema v2 (M1/M2), mapped to their closest M3 ink. Used only by the migration. */
export const LEGACY_INK_MAP: Readonly<Record<string, InkColor>> = {
  'iron-gall': 'classic-black',
  sepia: 'dark-brown',
  'midnight-blue': 'royal-blue',
  oxblood: 'vintage-red',
  forest: 'classic-black',
};

/**
 * One page of the diary. Exactly one entry exists per calendar date:
 * `date` is unique in the database.
 */
export interface DiaryEntry {
  id: string;
  date: DiaryDate;
  content: string;
  /** Validated against `Mood` on write. */
  mood: Mood | null;
  inkColor: InkColor;
  /** Ids of the attached photographs (`photos` table), in the order they were added. */
  photos: string[];
  isSpecialMemory: boolean;
  /** Optional short name for a special memory ("Grandmother's 90th"). Null when not special. */
  specialTitle: string | null;
  /** ISO-8601 timestamps. */
  createdAt: string;
  updatedAt: string;
}

/** Fields a caller may supply when writing an entry; the repository owns ids and timestamps. */
export type DiaryEntryInput = Partial<
  Pick<DiaryEntry, 'content' | 'mood' | 'inkColor' | 'photos' | 'isSpecialMemory' | 'specialTitle'>
>;

/** What the writer can change on a page. The autosaver always persists a whole draft. */
export interface EntryDraft {
  content: string;
  mood: Mood | null;
  inkColor: InkColor;
  isSpecialMemory: boolean;
  specialTitle: string;
}

/** Longest special-memory title, in characters. */
export const SPECIAL_TITLE_MAX = 60;

/**
 * A page with no words, no mood and no special mark is blank. A blank draft is never stored, and
 * an entry erased back to blank is removed, unless photographs are attached to it (photos are
 * not part of the draft; the repository checks them). Ink alone does not make an entry.
 */
export const isBlankDraft = (draft: Pick<EntryDraft, 'content' | 'mood' | 'isSpecialMemory'>): boolean =>
  draft.content.trim() === '' && draft.mood === null && !draft.isSpecialMemory;

/** An image's bytes and MIME type, stored where the browser cannot store Blobs in IndexedDB. */
export interface StoredBytes {
  bytes: ArrayBuffer;
  type: string;
}

/** An image as stored: a Blob, or its bytes (see services/database/images.ts). */
export type StoredImage = Blob | StoredBytes;

/** A photograph attached to a date. The full image lives in `photoBlobs` under the same id. */
export interface PhotoRecord {
  id: string;
  date: DiaryDate;
  /** Small WebP/JPEG for the page; the full image is loaded only for the viewer. */
  thumbnail: StoredImage;
  /** MIME type of the stored full image. */
  type: string;
  width: number;
  height: number;
  /** Bytes of the stored full image. */
  size: number;
  createdAt: string;
}

export interface PhotoBlobRecord {
  id: string;
  blob: StoredImage;
}
