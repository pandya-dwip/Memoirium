import { useCallback, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Archive, Search, Settings2 } from 'lucide-react';
import type { DiaryHandle } from '@/components/diary/Diary';
import { useBackupExport, useBackupStatus } from '@/hooks/useBackup';
import type { ValidatedBackup } from '@/services/backup/backup.validate';
import { ArchiveSlip } from './ArchiveSlip';
import { BackupReminder } from './BackupReminder';
import { PreferencesSlip } from './PreferencesSlip';
import { RestoreSheet } from './RestoreSheet';
import { SearchSlip } from './SearchSlip';

interface DeskToolsProps {
  diary: RefObject<DiaryHandle | null>;
  /** While the diary is locked, it cannot be searched, backed up or restored. */
  locked: boolean;
  /** A PIN was just set by this (unlocked) reader: keep the session open until the book closes. */
  onLockEnabled: () => void;
}

type Tool = 'search' | 'archive' | 'preferences' | null;

/**
 * Brass things within reach on the desk: a magnifying glass to search the diary, the archive
 * (backups), and the preferences (the room's light, sounds, the PIN). Each opens a paper slip.
 */
export function DeskTools({ diary, locked, onLockEnabled }: DeskToolsProps) {
  const [open, setOpen] = useState<Tool>(null);
  const [inspecting, setInspecting] = useState<{ backup: ValidatedBackup; fileName: string } | null>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const archiveButton = useRef<HTMLButtonElement>(null);
  const prefsButton = useRef<HTMLButtonElement>(null);
  const toggle = (tool: Exclude<Tool, null>) => setOpen((current) => (current === tool ? null : tool));

  const flush = useCallback(() => diary.current?.flush() ?? Promise.resolve(true), [diary]);
  const status = useBackupStatus();
  const backup = useBackupExport(flush, status.refresh);

  return (
    <div className="desk-tools">
      {!locked && (
        <Tool label="Search" title="Search the diary" icon={<Search aria-hidden strokeWidth={1.6} />} buttonRef={searchButton} expanded={open === 'search'} onClick={() => toggle('search')} />
      )}
      {!locked && (
        <Tool
          label="Archive"
          title={status.due ? 'Archive: a backup is due' : 'Archive: back up or restore the diary'}
          icon={<Archive aria-hidden strokeWidth={1.6} />}
          buttonRef={archiveButton}
          expanded={open === 'archive'}
          onClick={() => toggle('archive')}
          badge={status.due}
        />
      )}
      <Tool
        label="Preferences"
        title="Preferences: light, sound and lock"
        icon={<Settings2 aria-hidden strokeWidth={1.6} />}
        buttonRef={prefsButton}
        expanded={open === 'preferences'}
        onClick={() => toggle('preferences')}
      />

      {open === 'search' && !locked && (
        <SearchSlip
          anchorRef={searchButton}
          onClose={() => setOpen(null)}
          flush={flush}
          onNavigate={(date) => {
            setOpen(null);
            diary.current?.goTo(date);
          }}
        />
      )}
      {open === 'archive' && !locked && (
        <ArchiveSlip
          anchorRef={archiveButton}
          onClose={() => setOpen(null)}
          status={status}
          backup={backup}
          onInspect={(valid, fileName) => {
            setOpen(null);
            setInspecting({ backup: valid, fileName });
          }}
        />
      )}
      {open === 'preferences' && <PreferencesSlip anchorRef={prefsButton} onClose={() => setOpen(null)} onLockEnabled={onLockEnabled} />}
      {inspecting && !locked && (
        <RestoreSheet
          backup={inspecting.backup}
          fileName={inspecting.fileName}
          flush={flush}
          saveCurrent={backup}
          onClose={() => setInspecting(null)}
        />
      )}
      {status.remind && !locked && open === null && !inspecting && <BackupReminder onOpenArchive={() => setOpen('archive')} />}
    </div>
  );
}

interface ToolProps {
  label: string;
  title: string;
  icon: ReactNode;
  buttonRef: RefObject<HTMLButtonElement | null>;
  expanded: boolean;
  onClick: () => void;
  badge?: boolean;
}

function Tool({ label, title, icon, buttonRef, expanded, onClick, badge = false }: ToolProps) {
  return (
    <button ref={buttonRef} type="button" className="desk-tool" aria-haspopup="dialog" aria-expanded={expanded} aria-label={title} title={title} onClick={onClick}>
      <span className="desk-tool__disc">
        {icon}
        {badge && <span className="desk-tool__badge" aria-hidden />}
      </span>
      <span className="desk-tool__label">{label}</span>
    </button>
  );
}
