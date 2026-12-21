import { useEffect, useState } from 'react';
import { listEntryMarksInRange } from '@/services/database/diary.repository';
import type { DiaryDate } from '@/types/diary.types';
import { monthBounds } from '@/utils/date.utils';

export interface MonthMarks {
  written: ReadonlySet<DiaryDate>;
  special: ReadonlySet<DiaryDate>;
}

/**
 * Which days of a month hold an entry, and which are special memories, for the almanac.
 * Reads one month of entries' text fields (never photographs). `null` while loading or on error.
 */
export function useMonthMarks(year: number, month: number): MonthMarks | null {
  const [result, setResult] = useState<{ key: string; marks: MonthMarks } | null>(null);
  const key = `${year}-${month}`;

  useEffect(() => {
    let cancelled = false;
    const { first, last } = monthBounds(year, month);
    listEntryMarksInRange(first, last)
      .then(({ written, special }) => {
        if (!cancelled) setResult({ key: `${year}-${month}`, marks: { written: new Set(written), special: new Set(special) } });
      })
      .catch((error: unknown) => console.error('[memoirium] Could not read the month', error));
    return () => {
      cancelled = true;
    };
  }, [year, month]);

  return result?.key === key ? result.marks : null;
}
