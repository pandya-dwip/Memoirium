import type { SaveStatus as Status } from '@/services/diary/autosave.service';

interface SaveStatusProps {
  status: Status;
  onRetry: () => void;
}

/**
 * A pencilled note in the page footer: "saving…", then "saved" (which fades), or, if the write
 * failed, "not saved — try again". The words on the page are kept either way.
 * Announced politely to screen readers; never a toast.
 */
export function SaveStatus({ status, onRetry }: SaveStatusProps) {
  return (
    <span className="save-status" data-status={status} role="status" aria-live="polite">
      {(status === 'pending' || status === 'saving') && <span className="save-status__text">saving…</span>}
      {status === 'saved' && (
        <span key="saved" className="save-status__text save-status__text--saved">
          saved
        </span>
      )}
      {status === 'error' && (
        <button type="button" className="save-status__retry" onClick={onRetry} title="Your words are safe on the page. Try saving them again.">
          not saved — try again
        </button>
      )}
    </span>
  );
}
