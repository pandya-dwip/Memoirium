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
