import { useCallback, useEffect, useRef, useState } from 'react';
import { asBlob } from '@/services/database/images';
import { APP_CONFIG, DEFAULT_SETTINGS } from '@/app/app.config';
import { getEntriesByDates, syncEntry } from '@/services/database/diary.repository';
import { addPhoto, listPhotosByDates, removePhoto as deletePhoto } from '@/services/database/photo.repository';
import { getSetting, setSetting } from '@/services/database/settings.repository';
import type { SaveStatus } from '@/services/diary/autosave.service';
import { PhotoError, processPhoto } from '@/services/photos/photo.service';
import type { DiaryDate, DiaryEntry, EntryDraft, InkColor, PhotoRecord } from '@/types/diary.types';
import { useAutosave } from './useAutosave';

/** A photograph as a page shows it: a thumbnail object URL owned by the diary store. */
export interface PagePhoto {
  id: string;
  /** `blob:` URL of the thumbnail. Revoked when the photograph is removed or the store unmounts. */
  thumbUrl: string;
  width: number;
  height: number;
}

export interface PageState {
  /** `loading` pages are read-only, so typing can never race ahead of the stored entry. */
  load: 'loading' | 'ready' | 'error';
  draft: EntryDraft;
  /** Whether IndexedDB currently holds an entry for this date. */
  stored: boolean;
  save: SaveStatus;
  /** Photographs on this day, in the order attached. */
  photos: PagePhoto[];
  /** Photographs being prepared and stored right now. */
  developing: number;
  /** Why the last photograph could not be added, if it could not. */
  photoNote: string | null;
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
  /** Prepares and attaches photographs to a date, one after another. */
  addPhotos: (date: DiaryDate, files: readonly File[]) => Promise<void>;
  /** Removes one photograph. The entry and its words are kept. */
  removePhoto: (date: DiaryDate, id: string) => Promise<boolean>;
  dismissPhotoNote: (date: DiaryDate) => void;
  /** Forgets every loaded page (after saving), e.g. when the diary is locked again. */
  clear: () => Promise<void>;
}

const blankDraft = (inkColor: InkColor): EntryDraft => ({
  content: '',
  mood: null,
  inkColor,
  isSpecialMemory: false,
  specialTitle: '',
});

const draftOf = (entry: DiaryEntry): EntryDraft => ({
  content: entry.content,
  mood: entry.mood,
  inkColor: entry.inkColor,
  isSpecialMemory: entry.isSpecialMemory,
  specialTitle: entry.specialTitle ?? '',
});

const emptyPage = (ink: InkColor): PageState => ({
  load: 'loading',
  draft: blankDraft(ink),
  stored: false,
  save: 'idle',
  photos: [],
  developing: 0,
  photoNote: null,
});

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
  // Every thumbnail URL handed out, so none outlives its photograph or the store.
  const thumbUrls = useRef(new Map<string, string>());
  const generation = useRef(0);

  const photoOf = useCallback((record: PhotoRecord): PagePhoto => {
    let thumbUrl = thumbUrls.current.get(record.id);
    if (!thumbUrl) {
      // A thumbnail that cannot be read shows as an empty print rather than breaking the page.
      thumbUrl = URL.createObjectURL(asBlob(record.thumbnail) ?? new Blob([], { type: 'image/webp' }));
      thumbUrls.current.set(record.id, thumbUrl);
    }
    return { id: record.id, thumbUrl, width: record.width, height: record.height };
  }, []);

  const releasePhoto = useCallback((id: string) => {
    const url = thumbUrls.current.get(id);
    if (url) URL.revokeObjectURL(url);
    thumbUrls.current.delete(id);
  }, []);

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
        const gen = generation.current;
        const request = loadDefaultInk()
          .then(async (ink) => {
            if (gen !== generation.current) return;
            commit((prev) => {
              const next = { ...prev };
              for (const d of missing) next[d] = emptyPage(ink);
              return next;
            });
            const [entries, photos] = await Promise.all([getEntriesByDates(missing), listPhotosByDates(missing)]);
            if (gen !== generation.current) return; // the store was cleared meanwhile
            commit((prev) => {
              const next = { ...prev };
              for (const d of missing) {
                if (next[d]?.load !== 'loading') continue; // never replace a page already in use
                const entry = entries.get(d);
                next[d] = {
                  ...emptyPage(ink),
                  load: 'ready',
                  draft: entry ? draftOf(entry) : blankDraft(ink),
                  stored: Boolean(entry),
                  photos: (photos.get(d) ?? []).map(photoOf),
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
          .finally(() =>
            missing.forEach((d) => {
              if (loading.current.get(d) === request) loading.current.delete(d);
            }),
          );
        missing.forEach((d) => loading.current.set(d, request));
      }
      await Promise.all(dates.map((d) => loading.current.get(d)).filter(Boolean));
    },
    [commit, loadDefaultInk, photoOf],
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

  const addPhotos = useCallback(
    async (date: DiaryDate, files: readonly File[]) => {
      const page = pagesRef.current[date];
      if (!page || page.load !== 'ready' || files.length === 0) return;
      const room = APP_CONFIG.photos.maxPerDate - page.photos.length - page.developing;
      const accepted = files.slice(0, Math.max(0, room));
      const note = accepted.length < files.length ? `A day can hold ${APP_CONFIG.photos.maxPerDate} photographs.` : null;
      patchPage(date, { developing: page.developing + accepted.length, photoNote: note });
      for (const file of accepted) {
        try {
          const processed = await processPhoto(file);
          const ink = pagesRef.current[date]?.draft.inkColor ?? DEFAULT_SETTINGS.selectedInkColor;
          const record = await addPhoto(date, processed, ink);
          const current = pagesRef.current[date];
          if (current) patchPage(date, { photos: [...current.photos, photoOf(record)], stored: true });
          else releasePhoto(record.id);
        } catch (error) {
          // A refused file is the writer's to fix and is explained on the page; anything else is a fault.
          if (!(error instanceof PhotoError)) console.error('[memoirium] Could not add a photograph', error);
          const message = error instanceof PhotoError ? error.message : `"${file.name}" could not be kept. The browser may be out of space.`;
          patchPage(date, { photoNote: message });
        } finally {
          const current = pagesRef.current[date];
          if (current) patchPage(date, { developing: Math.max(0, current.developing - 1) });
        }
      }
    },
    [patchPage, photoOf, releasePhoto],
  );

  const removePhoto = useCallback(
    async (date: DiaryDate, id: string) => {
      try {
        await deletePhoto(id);
      } catch (error) {
        console.error('[memoirium] Could not remove a photograph', error);
        patchPage(date, { photoNote: 'The photograph could not be removed. Please try again.' });
        return false;
      }
      const page = pagesRef.current[date];
      if (page) patchPage(date, { photos: page.photos.filter((p) => p.id !== id), photoNote: null });
      releasePhoto(id);
      return true;
    },
    [patchPage, releasePhoto],
  );

  const dismissPhotoNote = useCallback((date: DiaryDate) => patchPage(date, { photoNote: null }), [patchPage]);

  const clear = useCallback(async () => {
    await saver.flushAll();
    generation.current += 1;
    loading.current.clear();
    for (const id of [...thumbUrls.current.keys()]) releasePhoto(id);
    commit(() => ({}));
  }, [saver, commit, releasePhoto]);

  // Revoke every thumbnail URL when the diary goes away.
  useEffect(() => {
    const urls = thumbUrls.current;
    return () => {
      for (const url of urls.values()) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  // Keep the ref honest if React ever re-renders with state we did not commit (e.g. StrictMode).
  useEffect(() => {
    pagesRef.current = pages;
  }, [pages]);

  return { pages, ensureLoaded, edit, flushAll, retry, addPhotos, removePhoto, dismissPhotoNote, clear };
}
