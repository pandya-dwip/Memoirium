import type { Mood } from './mood.types';

/** A calendar date normalized as `YYYY-MM-DD` (local time). */
export type DiaryDate = string;

/** Ink colours available for writing. Values are design-token names, not raw CSS. */
export const INK_COLORS = ['iron-gall', 'sepia', 'midnight-blue', 'oxblood', 'forest'] as const;
export type InkColor = (typeof INK_COLORS)[number];

/**
 * One page of the diary. Exactly one entry exists per calendar date:
 * `date` is unique in the database.
 */
export interface DiaryEntry {
  id: string;
  date: DiaryDate;
  content: string;
  /** Stored as a string so moods can evolve without a migration; validated against `Mood` on write. */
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
