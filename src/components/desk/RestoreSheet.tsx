import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { useBackupExport } from '@/hooks/useBackup';
import {
  planImport,
  restoreMerge,
  restoreReplace,
  type ConflictPolicy,
  type ImportMode,
  type ImportPlan,
  type ImportReport,
} from '@/services/backup/backup.import';
import { formatMb, type ValidatedBackup } from '@/services/backup/backup.validate';
import { otherTabsOpen } from '@/services/database/tabs';
import { useSettings } from '@/store/settings.context';
import { toDiaryDate } from '@/utils/date.utils';
import { formatDiaryHeading, formatDiaryShort } from '@/utils/formatting.utils';

interface RestoreSheetProps {
  backup: ValidatedBackup;
  fileName: string;
  /** Saves pending writing before anything is restored. */
  flush: () => Promise<boolean>;
  /** Makes a backup of the diary as it is now (offered before replacing it). */
  saveCurrent: ReturnType<typeof useBackupExport>;
  onClose: () => void;
}

type Phase = { status: 'review' } | { status: 'restoring' } | { status: 'done'; report: ImportReport } | { status: 'failed'; message: string };

const POLICIES: ReadonlyArray<[ConflictPolicy, string, string]> = [
  ['keep-existing', 'Keep this diary’s page', 'The backup’s version of those days is not used.'],
  ['use-backup', 'Use the backup’s page', 'Its words, mood, ink and special mark replace this diary’s. Photographs from both are kept.'],
  ['keep-both', 'Keep both writings', 'The backup’s words are added below this diary’s, under a dated line. Nothing is removed.'],
];

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * A backup laid on the desk for inspection before it goes into the diary: what it holds, what will
 * happen to the diary, and how days in both are handled. Replacing asks for explicit
 * confirmation. Restoring happens in one step that either completes or changes nothing; after it,
 * the diary is reopened from storage (and locks again if a PIN is set).
 */
export function RestoreSheet({ backup, fileName, flush, saveCurrent, onClose }: RestoreSheetProps) {
  const { settings } = useSettings();
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [planError, setPlanError] = useState(false);
  const [mode, setMode] = useState<ImportMode>('merge');
  const [policy, setPolicy] = useState<ConflictPolicy>('keep-existing');
  const [confirmed, setConfirmed] = useState(false);
  const [phase, setPhase] = useState<Phase>({ status: 'review' });
  const [otherTab, setOtherTab] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Pending writing is saved first, so the plan compares against what is really stored.
  useEffect(() => {
    let cancelled = false;
    void flush()
      .then(() => Promise.all([planImport(backup), otherTabsOpen()]))
      .then(([value, others]) => {
        if (cancelled) return;
        setPlan(value);
        setOtherTab(others);
      })
      .catch((error: unknown) => {
        console.error('[memoirium] Could not compare the backup with the diary', error);
        if (!cancelled) setPlanError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [backup, flush]);

  useEffect(() => {
    const opener = document.activeElement;
    heading.current?.focus();
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  // Escape closes the sheet (never the diary behind it), except while restoring or once done.
  const phaseRef = useRef(phase);
  useEffect(() => {
    phaseRef.current = phase;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      if (phaseRef.current.status === 'review' || phaseRef.current.status === 'failed') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const restore = async () => {
    setPhase({ status: 'restoring' });
    if (await otherTabsOpen()) {
      setOtherTab(true);
      setPhase({ status: 'review' });
      return;
    }
    try {
      await flush();
      const report = mode === 'replace' ? await restoreReplace(backup) : await restoreMerge(backup, policy);
      setPhase({ status: 'done', report });
    } catch (error) {
      console.error('[memoirium] Restore failed', error);
      setPhase({ status: 'failed', message: error instanceof Error && /Nothing was changed/.test(error.message) ? error.message : 'The backup could not be restored. Nothing was changed.' });
    }
  };

  const conflicts = plan?.conflictDates.length ?? 0;
  const canRestore = plan !== null && !otherTab && phase.status === 'review' && (mode === 'merge' || confirmed) && saveCurrent.state.status !== 'working';
  const made = formatDiaryHeading(toDiaryDate(new Date(backup.exportedAt)));

  return createPortal(
    <div className="restore-backdrop" data-diary-control>
      <div
        ref={sheet}
        className="restore-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="restore-title"
        onKeyDown={(event) => {
          if (event.key !== 'Tab') return;
          const focusable = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), [tabindex="0"]')];
          const first = focusable[0];
          const last = focusable.at(-1);
          if (event.shiftKey && (document.activeElement === first || document.activeElement === heading.current)) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
      >
        <h2 id="restore-title" ref={heading} tabIndex={-1} className="restore-sheet__title">
          {phase.status === 'done' ? 'The backup is in the diary' : 'A backup, examined'}
        </h2>

        {phase.status === 'done' ? (
          <Report report={phase.report} lockOn={settings.lock.enabled} />
        ) : (
          <>
            <dl className="restore-sheet__facts">
              <dt>File</dt>
              <dd>{fileName}</dd>
              <dt>Made on</dt>
              <dd>
                {made}, by MEMOIRIUM {backup.appVersion} (backup format {backup.formatVersion})
              </dd>
              <dt>Days written</dt>
              <dd>
                {backup.counts.entries}
                {backup.firstDate && backup.lastDate && ` (${formatDiaryShort(backup.firstDate)} – ${formatDiaryShort(backup.lastDate)})`}
              </dd>
              <dt>Photographs</dt>
              <dd>
                {backup.counts.photos}
                {backup.photoBytes > 0 && ` (${formatMb(backup.photoBytes)})`}
              </dd>
              <dt>Special memories</dt>
              <dd>{backup.counts.specialMemories}</dd>
            </dl>
            <p className="restore-sheet__checked">Every page and photograph in it was checked and is intact.</p>

            {plan === null && !planError && <p className="prefs__note">Comparing it with this diary…</p>}
            {planError && (
              <p className="prefs__problem" role="alert">
                This diary could not be read to compare it with the backup. Nothing was changed.
              </p>
            )}

            {plan && (
              <>
                <p className="restore-sheet__now">
                  This diary now holds {plural(plan.current.entries, 'day')} and {plural(plan.current.photos, 'photograph')}.
                </p>
                <fieldset className="restore-sheet__modes" disabled={phase.status === 'restoring'}>
                  <legend className="slip__title prefs__heading">How to restore</legend>
                  <label className="restore-option">
                    <input type="radio" name="restore-mode" checked={mode === 'merge'} onChange={() => setMode('merge')} />
                    <span>
                      <strong>Add it to this diary</strong>
                      <span className="restore-option__text">
                        {plural(plan.newDates.length, 'day')} only in the backup will be added.{' '}
                        {plan.identicalDates.length > 0 && `${plural(plan.identicalDates.length, 'day')} already here unchanged. `}
                        {conflicts > 0 ? `${plural(conflicts, 'day')} differ (see below). ` : 'No day differs. '}
                        Nothing is removed, and your preferences stay as they are.
                        {plan.duplicatePhotos > 0 && ` ${plural(plan.duplicatePhotos, 'photograph')} already here will not be added twice.`}
                      </span>
                    </span>
                  </label>
                  <label className="restore-option">
                    <input
                      type="radio"
                      name="restore-mode"
                      checked={mode === 'replace'}
                      onChange={() => {
                        setMode('replace');
                        setConfirmed(false);
                      }}
                    />
                    <span>
                      <strong>Replace this diary with it</strong>
                      <span className="restore-option__text">
                        Everything now in the diary is removed and the backup takes its place, with its preferences (light,
                        sounds, ink, bookmark).
                      </span>
                    </span>
                  </label>
                </fieldset>

                {mode === 'merge' && conflicts > 0 && (
                  <fieldset className="restore-sheet__policy" disabled={phase.status === 'restoring'}>
                    <legend className="slip__title prefs__heading">
                      {plural(conflicts, 'day is', 'days are')} in both, written differently
                    </legend>
                    <p className="prefs__note">
                      {plan.conflictDates.slice(0, 4).map((date) => formatDiaryShort(date)).join(', ')}
                      {conflicts > 4 && ` and ${conflicts - 4} more`}. For each of them:
                    </p>
                    {POLICIES.map(([value, label, text]) => (
                      <label key={value} className="restore-option">
                        <input type="radio" name="restore-policy" checked={policy === value} onChange={() => setPolicy(value)} />
                        <span>
                          <strong>{label}</strong>
                          <span className="restore-option__text">{text}</span>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                )}

                {mode === 'replace' && (
                  <div className="restore-sheet__warning" role="note">
                    <p>
                      <strong>
                        {plan.current.entries > 0 || plan.current.photos > 0
                          ? `The ${plural(plan.current.entries, 'day')} and ${plural(plan.current.photos, 'photograph')} now in this diary will be removed.`
                          : 'This diary is empty, so nothing will be lost.'}
                      </strong>{' '}
                      Days that are not in the backup will be gone from this browser.
                    </p>
                    {(plan.current.entries > 0 || plan.current.photos > 0) && (
                      <p>
                        <button type="button" className="slip__quiet-action" disabled={saveCurrent.state.status === 'working'} onClick={() => void saveCurrent.run()}>
                          {saveCurrent.state.status === 'working' ? 'Making a backup of this diary…' : 'Make a backup of this diary first'}
                        </button>
                        {saveCurrent.state.status === 'done' && <span className="prefs__message"> {saveCurrent.state.message}</span>}
                        {saveCurrent.state.status === 'failed' && <span className="prefs__problem"> {saveCurrent.state.message}</span>}
                      </p>
                    )}
                    <label className="restore-confirm">
                      <input type="checkbox" checked={confirmed} disabled={phase.status === 'restoring'} onChange={(e) => setConfirmed(e.target.checked)} />
                      <span>I understand that this diary will be replaced by the backup.</span>
                    </label>
                  </div>
                )}

                <p className="prefs__fineprint">
                  {settings.lock.enabled
                    ? 'Your PIN stays exactly as it is: backups never carry a PIN. The diary locks again after restoring.'
                    : 'Backups never carry a PIN. You can set one for this browser in Preferences.'}
                </p>
              </>
            )}

            {otherTab && (
              <p className="prefs__problem" role="alert">
                MEMOIRIUM is open in another tab or window. Close it first, so it cannot write old pages over the restored
                diary, then{' '}
                <button type="button" className="slip__quiet-action restore-sheet__inline" onClick={() => void otherTabsOpen().then(setOtherTab)}>
                  check again
                </button>
                .
              </p>
            )}
            <p className="prefs__message" role="status" aria-live="polite">
              {phase.status === 'restoring' && 'Restoring… please keep this page open.'}
            </p>
            {phase.status === 'failed' && (
              <p className="prefs__problem" role="alert">
                {phase.message}
              </p>
            )}
          </>
        )}

        <div className="restore-sheet__actions">
          {phase.status === 'done' ? (
            <button type="button" className="brass-button" onClick={() => window.location.reload()}>
              Return to the diary
            </button>
          ) : (
            <>
              <button type="button" className="slip__quiet-action" disabled={phase.status === 'restoring'} onClick={onClose}>
                {phase.status === 'failed' ? 'Close' : 'Cancel'}
              </button>
              {phase.status !== 'failed' && (
                <button type="button" className="brass-button" disabled={!canRestore} onClick={() => void restore()}>
                  {mode === 'replace' ? 'Replace the diary' : 'Add to the diary'}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Report({ report, lockOn }: { report: ImportReport; lockOn: boolean }) {
  const lines =
    report.mode === 'replace'
      ? [`The diary now holds ${plural(report.entriesAdded, 'day')} and ${plural(report.photosAdded, 'photograph')} from the backup.`, report.preferencesRestored ? 'Its preferences were restored.' : null]
      : [
          `${plural(report.entriesAdded, 'day')} added.`,
          report.entriesIdentical ? `${plural(report.entriesIdentical, 'day')} were already here.` : null,
          report.conflictsKept ? `${plural(report.conflictsKept, 'day')} kept as they were in this diary.` : null,
          report.conflictsReplaced ? `${plural(report.conflictsReplaced, 'day')} now hold the backup’s page.` : null,
          report.conflictsCombined ? `${plural(report.conflictsCombined, 'day')} now hold both writings.` : null,
          `${plural(report.photosAdded, 'photograph')} added.`,
          report.photosAlreadyPresent ? `${plural(report.photosAlreadyPresent, 'photograph')} were already here.` : null,
          report.photosNotAdded ? `${plural(report.photosNotAdded, 'photograph')} from kept days were not added.` : null,
          'Your preferences were not changed.',
        ];
  return (
    <div className="restore-sheet__report" role="status">
      {lines.filter(Boolean).map((line) => (
        <p key={line}>{line}</p>
      ))}
      <p className="prefs__fineprint">
        {lockOn ? 'The diary will reopen from storage and ask for your PIN.' : 'The diary will reopen from storage.'}
      </p>
    </div>
  );
}
