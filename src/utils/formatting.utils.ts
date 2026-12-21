import type { DiaryDate } from '@/types/diary.types';
import { fromDiaryDate } from './date.utils';

/** "Sunday, the 21st of December, 2026" — the heading style used on diary pages. */
export function formatDiaryHeading(value: DiaryDate, locale = 'en-GB'): string {
  const date = fromDiaryDate(value);
  const weekday = date.toLocaleDateString(locale, { weekday: 'long' });
  const month = date.toLocaleDateString(locale, { month: 'long' });
  return `${weekday}, the ${ordinal(date.getDate())} of ${month}, ${date.getFullYear()}`;
}

/** Compact form for navigation and lists, e.g. "21 Dec 2026". */
export function formatDiaryShort(value: DiaryDate, locale = 'en-GB'): string {
  return fromDiaryDate(value).toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed === '' ? 0 : trimmed.split(/\s+/u).length;
}
