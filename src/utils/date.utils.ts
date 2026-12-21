import type { DiaryDate } from '@/types/diary.types';

const DIARY_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (n: number): string => String(n).padStart(2, '0');

/** Formats a Date as `YYYY-MM-DD` using the user's local calendar day. */
export function toDiaryDate(date: Date): DiaryDate {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayDiaryDate(): DiaryDate {
  return toDiaryDate(new Date());
}

/** True only for a real calendar date in `YYYY-MM-DD` form (rejects 2025-02-30). */
export function isValidDiaryDate(value: string): value is DiaryDate {
  const match = DIARY_DATE_PATTERN.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number) as [number, number, number, number];
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

/** Parses a `YYYY-MM-DD` string into a local-midnight Date. */
export function fromDiaryDate(value: DiaryDate): Date {
  if (!isValidDiaryDate(value)) {
    throw new RangeError(`Invalid diary date: "${value}"`);
  }
  const [y, m, d] = value.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
}

/** Shifts a diary date by a number of days, crossing month/year boundaries correctly. */
export function addDays(value: DiaryDate, days: number): DiaryDate {
  const date = fromDiaryDate(value);
  date.setDate(date.getDate() + days);
  return toDiaryDate(date);
}

export function nowIso(): string {
  return new Date().toISOString();
}

const MS_PER_DAY = 86_400_000;

/**
 * Whole days from 1970-01-01 to this calendar date. Computed on the date's Y/M/D in UTC, so
 * daylight-saving changes in the user's zone can never make a day 23 or 25 hours long.
 */
export function dayNumber(value: DiaryDate): number {
  if (!isValidDiaryDate(value)) throw new RangeError(`Invalid diary date: "${value}"`);
  const [y, m, d] = value.split('-').map(Number) as [number, number, number];
  return Math.round(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: DiaryDate, to: DiaryDate): number {
  return dayNumber(to) - dayNumber(from);
}

/**
 * The left-hand date of the two-page spread holding `value`.
 * Spreads are anchored on even day numbers, so a date always falls on the same side of the book
 * whichever way the reader arrives at it: left = earlier day, right = the following day.
 */
export function spreadStartFor(value: DiaryDate): DiaryDate {
  return dayNumber(value) % 2 === 0 ? value : addDays(value, -1);
}

/** Both dates of the spread starting at `left`. */
export function spreadDates(left: DiaryDate): [DiaryDate, DiaryDate] {
  return [left, addDays(left, 1)];
}

/** 1 for the 1st of January … 365/366 for the 31st of December. */
export function dayOfYear(value: DiaryDate): number {
  const year = Number(value.slice(0, 4));
  return daysBetween(`${year}-01-01`, value) + 1;
}

/** `YYYY-MM-DD` strings sort chronologically, so plain comparison is exact. */
export const isAfter = (a: DiaryDate, b: DiaryDate): boolean => a > b;

/** First and last dates of a month (`month` is 1–12). */
export function monthBounds(year: number, month: number): { first: DiaryDate; last: DiaryDate } {
  const first = toDiaryDate(new Date(year, month - 1, 1));
  const last = toDiaryDate(new Date(year, month, 0));
  return { first, last };
}

/**
 * Six weeks of dates covering a month, starting on Monday (null = a day outside the month).
 * Always 42 cells so the calendar never changes height between months.
 */
export function monthGrid(year: number, month: number): (DiaryDate | null)[] {
  const { first } = monthBounds(year, month);
  const lead = (fromDiaryDate(first).getDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(year, month, 0).getDate();
  return Array.from({ length: 42 }, (_, i) => {
    const day = i - lead + 1;
    return day >= 1 && day <= daysInMonth ? addDays(first, day - 1) : null;
  });
}
