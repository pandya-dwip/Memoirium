import { useCallback, useEffect, useRef, useState } from 'react';
import { getSetting, setSetting } from '@/services/database/settings.repository';
import type { DiaryDate } from '@/types/diary.types';
import { isValidDiaryDate } from '@/utils/date.utils';

export interface Bookmark {
  /** False until the stored date has been read. */
  ready: boolean;
  /** The last date the reader visited, or null on first use. */
  date: DiaryDate | null;
  /** Moves the ribbon and remembers the date in IndexedDB (settings: `lastVisitedDate`). */
  mark: (date: DiaryDate) => void;
}

/** The ribbon's position, persisted through the settings repository so it survives restarts. */
export function useBookmark(): Bookmark {
  const [state, setState] = useState<{ ready: boolean; date: DiaryDate | null }>({ ready: false, date: null });
  const lastWritten = useRef<DiaryDate | null>(null);

  useEffect(() => {
    let cancelled = false;
    getSetting('lastVisitedDate')
      .then((stored) => {
        const date = stored && isValidDiaryDate(stored) ? stored : null;
        lastWritten.current = date;
        if (!cancelled) setState({ ready: true, date });
      })
      .catch((error: unknown) => {
        console.error('[memoirium] Could not read the bookmark', error);
        if (!cancelled) setState({ ready: true, date: null });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const mark = useCallback((date: DiaryDate) => {
    setState((prev) => (prev.date === date ? prev : { ...prev, date }));
    if (lastWritten.current === date) return;
    lastWritten.current = date;
    setSetting('lastVisitedDate', date).catch((error: unknown) => {
      lastWritten.current = null;
      console.error('[memoirium] Could not save the bookmark', error);
    });
  }, []);

  return { ...state, mark };
}
