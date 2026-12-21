import { useCallback, useEffect, useState } from 'react';
import { createBackup, type BackupResult, type ExportProgress } from '@/services/backup/backup.export';
import { saveBackupFile } from '@/services/backup/backup.file';
import { firstWrittenAt, isBackupDue, recordBackup, shouldRemind } from '@/services/backup/backup.status';
import { formatMb } from '@/services/backup/backup.validate';
import { isQuotaError } from '@/services/database/storage';
import { useSettings } from '@/store/settings.context';

export interface BackupStatus {
  /** A backup is due by the reminder setting (whether or not the reminder was dismissed). */
  due: boolean;
  /** Due and not dismissed: show the reminder. */
  remind: boolean;
  /** Re-reads when the diary was first written in (after writing or restoring). */
  refresh: () => void;
}

/** Whether a backup is due, from the settings and the diary's first entry. Rechecked hourly. */
export function useBackupStatus(): BackupStatus {
  const { ready, settings } = useSettings();
  const [first, setFirst] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    firstWrittenAt()
      .then((value) => !cancelled && setFirst(value))
      .catch((error: unknown) => console.error('[memoirium] Could not read the backup status', error));
    return () => {
      cancelled = true;
    };
  }, [ready, generation]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60 * 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  return {
    due: ready && isBackupDue(settings, first, now),
    remind: ready && shouldRemind(settings, first, now),
    refresh: useCallback(() => {
      setNow(Date.now());
      setGeneration((g) => g + 1);
    }, []),
  };
}

export type ExportState =
  | { status: 'idle' }
  | { status: 'working'; progress: ExportProgress | null }
  | { status: 'done'; message: string; note: string | null }
  | { status: 'cancelled' }
  | { status: 'failed'; message: string };

/**
 * Making a backup file: saves pending writing first, takes the snapshot, hands the file to the
 * reader, and only then records the backup time. A cancelled save dialog records nothing.
 */
export function useBackupExport(flush: () => Promise<boolean>, onRecorded: () => void) {
  const { reload } = useSettings();
  const [state, setState] = useState<ExportState>({ status: 'idle' });

  const run = useCallback(async () => {
    setState({ status: 'working', progress: null });
    let result: BackupResult;
    let flushed = true;
    try {
      flushed = await flush();
      result = await createBackup((progress) => setState({ status: 'working', progress }));
    } catch (error) {
      console.error('[memoirium] Backup failed', error);
      setState({
        status: 'failed',
        message: isQuotaError(error)
          ? 'The backup could not be made: the browser is out of space for the file. No backup was made.'
          : 'The backup could not be made. No backup was made; please try again.',
      });
      return;
    }
    try {
      const outcome = await saveBackupFile(result.blob, result.fileName);
      if (outcome === 'cancelled') {
        setState({ status: 'cancelled' });
        return;
      }
      await recordBackup(result.exportedAt);
      await reload();
      onRecorded();
      const { entries, photos } = result.counts;
      const notes = [
        !flushed ? 'One page could not be saved just now, so the file holds its last saved words.' : null,
        result.missingOriginals ? `${result.missingOriginals} photograph${result.missingOriginals === 1 ? ' was' : 's were'} already missing a full image; the small copy was kept.` : null,
      ].filter(Boolean);
      setState({
        status: 'done',
        message: `${outcome === 'saved' ? 'Saved' : 'Downloaded'} ${result.fileName} (${formatMb(result.blob.size)}): ${entries} day${entries === 1 ? '' : 's'} and ${photos} photograph${photos === 1 ? '' : 's'}.`,
        note: notes.length ? notes.join(' ') : null,
      });
    } catch (error) {
      console.error('[memoirium] Saving the backup file failed', error);
      setState({ status: 'failed', message: 'The backup file could not be saved. No backup was recorded; please try again.' });
    }
  }, [flush, reload, onRecorded]);

  return { state, run };
}
