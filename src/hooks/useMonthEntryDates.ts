import { useEffect, useState } from 'react';
import { listEntryDatesInRange } from '@/services/database/diary.repository';
import type { DiaryDate } from '@/types/diary.types';
import { monthBounds } from '@/utils/date.utils';

/**
 * The dates in a month that have a stored entry, for the calendar's ink dots.
 * Reads index keys only (no entry bodies). `null` while loading or if the read failed.
 */
export function useMonthEntryDates(year: number, month: number): ReadonlySet<DiaryDate> | null {
  const [result, setResult] = useState<{ key: string; dates: ReadonlySet<DiaryDate> } | null>(null);
  const key = `${year}-${month}`;

  useEffect(() => {
    let cancelled = false;
    const { first, last } = monthBounds(year, month);
    listEntryDatesInRange(first, last)
      .then((dates) => {
        if (!cancelled) setResult({ key: `${year}-${month}`, dates: new Set(dates) });
      })
      .catch((error: unknown) => console.error('[memoirium] Could not read the month', error));
    return () => {
      cancelled = true;
    };
  }, [year, month]);

  return result?.key === key ? result.dates : null;
}
