import { useCallback, useEffect, useRef, useState } from 'react';
import { APP_CONFIG, DEFAULT_SETTINGS } from '@/app/app.config';
import { getEntriesByDates, syncEntry } from '@/services/database/diary.repository';
import { getSetting, setSetting } from '@/services/database/settings.repository';
import type { SaveStatus } from '@/services/diary/autosave.service';
import type { DiaryDate, EntryDraft, InkColor } from '@/types/diary.types';
import { useAutosave } from './useAutosave';

export interface PageState {
  /** `loading` pages are read-only, so typing can never race ahead of the stored entry. */
  load: 'loading' | 'ready' | 'error';
  draft: EntryDraft;
  /** Whether IndexedDB currently holds an entry for this date. */
  stored: boolean;
  save: SaveStatus;
}

export interface DiaryStore {
  /** Pages by date, for every date requested so far this session (drafts included). */
  pages: Readonly<Record<DiaryDate, PageState>>;
  /** Loads the entries for these dates if not already loaded (or retries a failed load). */
  ensureLoaded: (dates: readonly DiaryDate[]) => Promise<void>;
  /** Changes a page's draft and schedules an autosave. Ignored until the page has loaded. */
  edit: (date: DiaryDate, change: Partial<EntryDraft>) => void;
  /** Writes pending changes now: before turning a page, jumping, or closing the book. */
  flushAll: () => Promise<boolean>;
  /** Retries a failed save for one date. */
  retry: (date: DiaryDate) => Promise<boolean>;
}

const blankDraft = (inkColor: InkColor): EntryDraft => ({ content: '', mood: null, inkColor });

/**
 * The diary's entries as the reader sees them: loaded per date on demand, edited as drafts in
 * memory, and written back through the autosaver. Drafts outlive navigation, so turning away
 * from a page mid-sentence loses nothing even before the save completes.
 */
export function useDiary(): DiaryStore {
  const [pages, setPages] = useState<Record<DiaryDate, PageState>>({});
  // Mirror of `pages` for synchronous reads in event handlers (several edits per frame).
  const pagesRef = useRef(pages);
  const loading = useRef(new Map<DiaryDate, Promise<void>>());
  const defaultInk = useRef<Promise<InkColor> | null>(null);

  const commit = useCallback((update: (prev: Record<DiaryDate, PageState>) => Record<DiaryDate, PageState>) => {
    pagesRef.current = update(pagesRef.current);
    setPages(pagesRef.current);
  }, []);

  const patchPage = useCallback(
    (date: DiaryDate, patch: Partial<PageState>) =>
      commit((prev) => {
        const page = prev[date];
        return page ? { ...prev, [date]: { ...page, ...patch } } : prev;
      }),
    [commit],
  );

  const saver = useAutosave({
    delayMs: APP_CONFIG.autosaveDelayMs,
    save: async (date, draft) => {
      const entry = await syncEntry(date, draft);
      patchPage(date, { stored: entry !== null });
    },
    onStatus: (date, status, error) => {
      if (status === 'error') console.error(`[memoirium] Could not save ${date}`, error);
      patchPage(date, { save: status });
    },
  });

  /** The pen a blank page starts with: the last ink the writer chose. */
  const loadDefaultInk = useCallback((): Promise<InkColor> => {
    defaultInk.current ??= getSetting('selectedInkColor').catch(() => DEFAULT_SETTINGS.selectedInkColor);
    return defaultInk.current;
  }, []);

  const ensureLoaded = useCallback(
    async (dates: readonly DiaryDate[]) => {
      const missing = [...new Set(dates)].filter((d) => {
        const page = pagesRef.current[d];
        return (!page || page.load === 'error') && !loading.current.has(d);
      });
      if (missing.length > 0) {
        // Registered synchronously (before any await) so overlapping calls share one read.
        const request = loadDefaultInk()
          .then(async (ink) => {
            commit((prev) => {
              const next = { ...prev };
              for (const d of missing) next[d] = { load: 'loading', draft: blankDraft(ink), stored: false, save: 'idle' };
              return next;
            });
            const entries = await getEntriesByDates(missing);
            commit((prev) => {
              const next = { ...prev };
              for (const d of missing) {
                if (next[d]?.load !== 'loading') continue; // never replace a page already in use
                const entry = entries.get(d);
                next[d] = {
                  load: 'ready',
                  draft: entry ? { content: entry.content, mood: entry.mood, inkColor: entry.inkColor } : blankDraft(ink),
                  stored: Boolean(entry),
                  save: 'idle',
                };
              }
              return next;
            });
          })
          .catch((error: unknown) => {
            console.error('[memoirium] Could not read entries', missing, error);
            commit((prev) => {
              const next = { ...prev };
              for (const d of missing) if (next[d]) next[d] = { ...next[d], load: 'error' };
              return next;
            });
          })
          .finally(() => missing.forEach((d) => loading.current.delete(d)));
        missing.forEach((d) => loading.current.set(d, request));
      }
      await Promise.all(dates.map((d) => loading.current.get(d)).filter(Boolean));
    },
    [commit, loadDefaultInk],
  );

  const edit = useCallback(
    (date: DiaryDate, change: Partial<EntryDraft>) => {
      const page = pagesRef.current[date];
      if (!page || page.load !== 'ready') return;
      const draft = { ...page.draft, ...change };
      commit((prev) => ({ ...prev, [date]: { ...page, draft } }));
      saver.update(date, draft);
      if (change.inkColor && change.inkColor !== page.draft.inkColor) {
        // The chosen ink becomes the pen for pages not yet written.
        defaultInk.current = Promise.resolve(change.inkColor);
        setSetting('selectedInkColor', change.inkColor).catch((error: unknown) =>
          console.error('[memoirium] Could not remember the ink', error),
        );
      }
    },
    [commit, saver],
  );

  const flushAll = useCallback(() => saver.flushAll(), [saver]);
  const retry = useCallback((date: DiaryDate) => saver.flush(date), [saver]);

  // Keep the ref honest if React ever re-renders with state we did not commit (e.g. StrictMode).
  useEffect(() => {
    pagesRef.current = pages;
  }, [pages]);

  return { pages, ensureLoaded, edit, flushAll, retry };
}
