import type { DiaryDate } from '@/types/diary.types';
import { addDays, todayDiaryDate } from '@/utils/date.utils';

/**
 * M2 DEMONSTRATION CONTENT ONLY.
 * Static pages so the book can be opened and leafed through. M3 replaces this with
 * entries read from IndexedDB, one page per date.
 */

export interface DiaryPageContent {
  /** 1-based page number printed in the footer. */
  pageNumber: number;
  date: DiaryDate;
  /** Handwritten lines, one per ruled line. Empty = a blank page waiting to be written. */
  lines: readonly string[];
}

export interface DiarySpread {
  left: DiaryPageContent;
  right: DiaryPageContent;
}

const SAMPLE_WRITING: Record<number, readonly string[]> = {
  0: ['The first frost came tonight.', 'I found this old book at the back', 'of the shelf and it felt right', 'to begin again.'],
  1: ['Walked by the river after supper.', 'The light went gold, then grey.'],
  3: ['A letter from home. I read it twice', 'by the window before I opened', 'the rest of the post.'],
  4: ['Quiet day. Tea, rain, and a chapter', 'I had been saving.'],
  5: ['Today begins here.'],
  8: ['Note to self: write more often.'],
};

const PAGE_COUNT = 12;
/** Index of the page dated today. */
const TODAY_PAGE = 5;

export function buildSampleSpreads(today: DiaryDate = todayDiaryDate()): DiarySpread[] {
  const pages: DiaryPageContent[] = Array.from({ length: PAGE_COUNT }, (_, i) => ({
    pageNumber: i + 1,
    date: addDays(today, i - TODAY_PAGE),
    lines: SAMPLE_WRITING[i] ?? [],
  }));
  const spreads: DiarySpread[] = [];
  for (let i = 0; i + 1 < pages.length; i += 2) {
    spreads.push({ left: pages[i]!, right: pages[i + 1]! });
  }
  return spreads;
}

/** The spread holding today's page: where the diary falls open. */
export const SAMPLE_INITIAL_SPREAD = Math.floor(TODAY_PAGE / 2);
