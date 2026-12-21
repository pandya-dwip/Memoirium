import { useEffect, useRef } from 'react';
import { EntryAutosaver, type AutosaverOptions } from '@/services/diary/autosave.service';

/**
 * Owns one EntryAutosaver for the component's lifetime.
 * - Flushes everything when the page is being hidden or unloaded (tab closed, app switched).
 * - Asks the browser to confirm leaving while changes are still unsaved, so a closing tab
 *   cannot silently drop the last few words.
 * - Flushes on unmount.
 *
 * `options` is read through a ref, so callers may pass fresh callbacks on every render.
 */
export function useAutosave(options: AutosaverOptions): EntryAutosaver {
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const saverRef = useRef<EntryAutosaver | null>(null);
  saverRef.current ??= new EntryAutosaver({
    delayMs: options.delayMs,
    save: (date, draft) => optionsRef.current.save(date, draft),
    onStatus: (date, status, error) => optionsRef.current.onStatus?.(date, status, error),
  });
  const saver = saverRef.current;

  useEffect(() => {
    const flush = () => void saver.flushAll();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!saver.hasUnsaved()) return;
      flush();
      event.preventDefault();
    };
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('visibilitychange', onVisibility);
      void saver.flushAll().finally(() => saver.dispose());
    };
  }, [saver]);

  return saver;
}
