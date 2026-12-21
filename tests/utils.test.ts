import { describe, expect, it } from 'vitest';
import { addDays, fromDiaryDate, isValidDiaryDate, toDiaryDate } from '@/utils/date.utils';
import { countWords, formatDiaryHeading, ordinal } from '@/utils/formatting.utils';

describe('date utils', () => {
  it('normalizes to local YYYY-MM-DD', () => {
    expect(toDiaryDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('validates real calendar dates only', () => {
    expect(isValidDiaryDate('2024-02-29')).toBe(true);
    expect(isValidDiaryDate('2025-02-29')).toBe(false);
    expect(isValidDiaryDate('2026-13-01')).toBe(false);
    expect(isValidDiaryDate('26-12-21')).toBe(false);
  });

  it('round-trips and shifts across boundaries', () => {
    expect(toDiaryDate(fromDiaryDate('2026-12-21'))).toBe('2026-12-21');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
  });
});

describe('formatting utils', () => {
  it('formats headings and ordinals', () => {
    expect(ordinal(1)).toBe('1st');
    expect(ordinal(12)).toBe('12th');
    expect(ordinal(22)).toBe('22nd');
    expect(formatDiaryHeading('2026-12-21')).toBe('Monday, the 21st of December, 2026');
  });

  it('counts words', () => {
    expect(countWords('  ')).toBe(0);
    expect(countWords('Dear diary,\n today I')).toBe(4);
  });
});
