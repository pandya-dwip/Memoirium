import { useEffect, useRef, useState, type RefObject } from 'react';
import { PageSlip } from '@/components/common/PageSlip';
import type { BackupStatus } from '@/hooks/useBackup';
import type { useBackupExport } from '@/hooks/useBackup';
import { REMINDER_DAYS } from '@/services/backup/backup.status';
import { BackupError, formatMb, readBackupFile, validateBackup, type ValidatedBackup } from '@/services/backup/backup.validate';
import { requestPersistence, storageStatus, type StorageStatus } from '@/services/database/storage';
import { useSettings } from '@/store/settings.context';
import type { BackupReminder } from '@/types/settings.types';
import { toDiaryDate } from '@/utils/date.utils';
import { formatDiaryHeading } from '@/utils/formatting.utils';

interface ArchiveSlipProps {
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  status: BackupStatus;
  backup: ReturnType<typeof useBackupExport>;
  /** A backup file passed every check: show it for inspection before anything changes. */
  onInspect: (backup: ValidatedBackup, fileName: string) => void;
}

const REMINDERS: ReadonlyArray<[BackupReminder, string]> = [
  ['off', 'Never'],
  ['weekly', 'Weekly'],
  ['monthly', 'Monthly'],
  ['quarterly', 'Every three months'],
];

type CheckState = { status: 'idle' } | { status: 'checking'; text: string } | { status: 'failed'; message: string };

/**
 * The archive: keeping the diary safe outside this browser. Make a backup file, restore one, see
 * when the last file was made, choose how often to be reminded, and how this browser stores it.
 */
export function ArchiveSlip({ anchorRef, onClose, status, backup, onInspect }: ArchiveSlipProps) {
  const { settings, update } = useSettings();
  const fileInput = useRef<HTMLInputElement>(null);
  const [check, setCheck] = useState<CheckState>({ status: 'idle' });
  const [storage, setStorage] = useState<StorageStatus | null>(null);
  const [persistNote, setPersistNote] = useState<string | null>(null);
  const exporting = backup.state.status === 'working';

  useEffect(() => {
    void storageStatus().then(setStorage);
  }, []);

  const last = settings.lastBackupAt ? formatDiaryHeading(toDiaryDate(new Date(settings.lastBackupAt))) : null;

  const inspect = async (file: File) => {
    setCheck({ status: 'checking', text: 'Reading the file…' });
    try {
      const text = await readBackupFile(file);
      const valid = await validateBackup(text, (p) =>
        setCheck({
          status: 'checking',
          text: p.stage === 'photos' && p.total > 0 ? `Checking photograph ${Math.min(p.done + 1, p.total)} of ${p.total}…` : 'Checking every page…',
        }),
      );
      setCheck({ status: 'idle' });
      onInspect(valid, file.name);
    } catch (error) {
      if (error instanceof BackupError) {
        if (import.meta.env.DEV && error.details.length) console.warn('[memoirium] Backup rejected:', error.code, error.details);
        setCheck({ status: 'failed', message: error.message + (error.details.length ? ` ${error.details.slice(0, 3).join(' ')}` : '') });
      } else {
        console.error('[memoirium] Backup check failed', error);
        setCheck({ status: 'failed', message: 'The file could not be checked. Nothing was changed.' });
      }
    }
  };

  return (
    <PageSlip label="The archive: backups of the diary" className="desk-slip desk-slip--archive" anchorRef={anchorRef} onClose={onClose}>
      <section className="prefs__section">
        <h3 className="slip__title prefs__heading">Backups</h3>
        <p className="archive__status">
          {last ? `The last backup file was made on ${last}.` : 'No backup file has been made in this browser yet.'}
          {status.due && <span className="archive__due"> A backup is due.</span>}
        </p>
        <div className="lock-settings__actions archive__actions">
          <button type="button" className="brass-button" data-autofocus disabled={exporting} onClick={() => void backup.run()}>
            {exporting ? 'Making the backup…' : 'Make a backup file'}
          </button>
        </div>
        <p className="prefs__message" role="status" aria-live="polite">
          {backup.state.status === 'working' &&
            (backup.state.progress && backup.state.progress.photosTotal > 0
              ? `Copying photograph ${backup.state.progress.photosDone} of ${backup.state.progress.photosTotal}…`
              : 'Gathering every page…')}
          {backup.state.status === 'done' && backup.state.message}
          {backup.state.status === 'cancelled' && 'No file was saved, so no backup was made.'}
        </p>
        {backup.state.status === 'done' && backup.state.note && <p className="prefs__note">{backup.state.note}</p>}
        {backup.state.status === 'failed' && (
          <p className="prefs__problem" role="alert">
            {backup.state.message}
          </p>
        )}
        <p className="prefs__fineprint">
          A backup file holds everything in the diary, photographs included, as plain text. It is <strong>not encrypted</strong>:
          anyone who opens it can read your pages. Keep it somewhere private. MEMOIRIUM only knows when it last made a file, not
          whether you still have it.
        </p>
      </section>

      <section className="prefs__section">
        <h3 className="slip__title prefs__heading">Reminder</h3>
        <div className="choice-row" role="radiogroup" aria-label="Remind me to make a backup">
          {REMINDERS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={settings.backupReminder === value}
              className="choice"
              onClick={() => void update({ backupReminder: value, backupReminderSnoozedUntil: null })}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="prefs__note">
          {settings.backupReminder === 'off'
            ? 'You will not be reminded.'
            : `A quiet note appears on the desk when no backup file has been made for ${REMINDER_DAYS[settings.backupReminder]} days.`}
        </p>
      </section>

      <section className="prefs__section">
        <h3 className="slip__title prefs__heading">Restore</h3>
        <p className="prefs__note">
          Choose a MEMOIRIUM backup file. It is checked completely and shown to you first; nothing changes until you confirm.
        </p>
        <div className="lock-settings__actions archive__actions">
          <button
            type="button"
            className="brass-button"
            disabled={check.status === 'checking' || exporting}
            onClick={() => fileInput.current?.click()}
          >
            Restore from a backup file…
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void inspect(file);
            }}
          />
        </div>
        <p className="prefs__message" role="status" aria-live="polite">
          {check.status === 'checking' && check.text}
        </p>
        {check.status === 'failed' && (
          <p className="prefs__problem" role="alert">
            {check.message}
          </p>
        )}
      </section>

      <section className="prefs__section">
        <h3 className="slip__title prefs__heading">This browser</h3>
        <p className="prefs__note">
          {storage?.usage != null && storage.quota
            ? `MEMOIRIUM uses ${formatMb(storage.usage)} here, of about ${formatMb(storage.quota)} the browser allows.`
            : 'The browser does not say how much space MEMOIRIUM uses.'}{' '}
          {storage?.persisted === true
            ? 'The browser has agreed to keep this diary even when space runs low.'
            : storage?.persisted === false
              ? 'If space runs very low, the browser may clear sites it was not asked to keep, this diary included.'
              : ''}
        </p>
        {storage?.persisted === false && (
          <div className="lock-settings__actions archive__actions">
            <button
              type="button"
              className="slip__quiet-action"
              onClick={() =>
                void requestPersistence().then(async (granted) => {
                  setStorage(await storageStatus());
                  setPersistNote(granted ? 'The browser will keep this diary.' : 'The browser declined for now; it may agree later. Backups keep you safe either way.');
                })
              }
            >
              Ask the browser to keep this diary
            </button>
          </div>
        )}
        {persistNote && (
          <p className="prefs__message" role="status">
            {persistNote}
          </p>
        )}
      </section>
    </PageSlip>
  );
}
