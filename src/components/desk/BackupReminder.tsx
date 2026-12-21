import { useEffect, useState } from 'react';
import { snoozeReminder } from '@/services/backup/backup.status';
import { useSettings } from '@/store/settings.context';

interface BackupReminderProps {
  onOpenArchive: () => void;
}

const isWriting = (element: Element | null) =>
  element instanceof HTMLTextAreaElement || (element instanceof HTMLInputElement && element.type !== 'button') || (element as HTMLElement | null)?.isContentEditable === true;

/**
 * A small note tucked under the desk tools when a backup is due. It never appears while the
 * reader is writing, and once writing starts it stays away for the rest of the visit. Dismissing
 * it keeps it quiet for a week.
 */
export function BackupReminder({ onOpenArchive }: BackupReminderProps) {
  const { reload } = useSettings();
  const [quiet, setQuiet] = useState(() => isWriting(document.activeElement));

  useEffect(() => {
    if (quiet) return;
    const onFocus = (event: FocusEvent) => {
      if (isWriting(event.target as Element)) setQuiet(true);
    };
    document.addEventListener('focusin', onFocus);
    return () => document.removeEventListener('focusin', onFocus);
  }, [quiet]);

  if (quiet) return null;
  return (
    <aside className="backup-note" aria-label="Backup reminder">
      <p>It has been a while since the diary was last backed up.</p>
      <div className="backup-note__actions">
        <button type="button" className="slip__quiet-action" onClick={onOpenArchive}>
          Make a backup…
        </button>
        <button
          type="button"
          className="slip__quiet-action"
          onClick={() => {
            setQuiet(true);
            void snoozeReminder(Date.now()).then(reload);
          }}
        >
          Not now
        </button>
      </div>
    </aside>
  );
}
