import type { DiaryDate } from '@/types/diary.types';
import type { Mood } from '@/types/mood.types';
import { buildExcerpt, findMatches, parseQuery, type ExcerptSegment } from '@/services/search/search.service';
import { db } from './db';

export interface SearchResult {
  date: DiaryDate;
  mood: Mood | null;
  isSpecialMemory: boolean;
  specialTitle: string | null;
  /** Passage of the entry around the first match (empty if only the title matched). */
  excerpt: ExcerptSegment[];
  /** The title with matches marked, if it matched. */
  titleMatch: ExcerptSegment[] | null;
}

export interface SearchOutcome {
  results: SearchResult[];
  /** All matching entries, including those beyond `limit`. */
  total: number;
}

/**
 * Searches every saved entry's words and special-memory title, newest first.
 *
 * Strategy: one pass over the `entries` table in date order. Entries hold only text (images live
 * in `photos` / `photoBlobs`), so this never loads a photograph. A diary of ten years is about
 * 3,650 short records, which a scan handles in milliseconds; an inverted index would add write
 * cost and schema for no visible gain at this scale. Reads only, never writes.
 */
export async function searchEntries(query: string, limit = 50): Promise<SearchOutcome> {
  const parsed = parseQuery(query);
  if (parsed.needles.length === 0) return { results: [], total: 0 };
  const results: SearchResult[] = [];
  let total = 0;
  await db.entries
    .orderBy('date')
    .reverse()
    .each((entry) => {
      const inText = findMatches(entry.content, parsed);
      const title = entry.isSpecialMemory ? (entry.specialTitle ?? '') : '';
      const inTitle = title ? findMatches(title, parsed) : null;
      if (!inText && !inTitle) return;
      total += 1;
      if (results.length >= limit) return;
      results.push({
        date: entry.date,
        mood: entry.mood,
        isSpecialMemory: entry.isSpecialMemory,
        specialTitle: entry.specialTitle,
        excerpt: inText ? buildExcerpt(entry.content, inText) : [],
        titleMatch: inTitle ? buildExcerpt(title, inTitle, 200) : null,
      });
    });
  return { results, total };
}
