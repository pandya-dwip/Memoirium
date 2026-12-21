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
  /** Data URLs or Blob keys for attached photos (populated in a later milestone). */
  photos: string[];
  isSpecialMemory: boolean;
  /** ISO-8601 timestamps. */
  createdAt: string;
  updatedAt: string;
}

/** Fields a caller may supply when writing an entry; the repository owns ids and timestamps. */
export type DiaryEntryInput = Partial<
  Pick<DiaryEntry, 'content' | 'mood' | 'inkColor' | 'photos' | 'isSpecialMemory'>
>;

/** What the writer can change on a page. The autosaver always persists a whole draft. */
export interface EntryDraft {
  content: string;
  mood: Mood | null;
  inkColor: InkColor;
}

/**
 * A page with no words and no mood is not an entry: it is never stored, and an entry that is
 * erased back to blank is removed. (Ink alone does not make an entry.)
 */
export const isBlankDraft = (draft: Pick<EntryDraft, 'content' | 'mood'>): boolean =>
  draft.content.trim() === '' && draft.mood === null;
