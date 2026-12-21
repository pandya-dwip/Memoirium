import { useRef, useState, type RefObject } from 'react';
import { Search, Settings2 } from 'lucide-react';
import type { DiaryHandle } from '@/components/diary/Diary';
import { PreferencesSlip } from './PreferencesSlip';
import { SearchSlip } from './SearchSlip';

interface DeskToolsProps {
  diary: RefObject<DiaryHandle | null>;
  /** While the diary is locked, its index cannot be searched. */
  locked: boolean;
  /** A PIN was just set by this (unlocked) reader: keep the session open until the book closes. */
  onLockEnabled: () => void;
}

type Tool = 'search' | 'preferences' | null;

/**
 * Two brass things within reach on the desk: a magnifying glass to search the diary, and the
 * preferences (the room's light, sounds, the PIN). Each opens a paper slip beside it.
 */
export function DeskTools({ diary, locked, onLockEnabled }: DeskToolsProps) {
  const [open, setOpen] = useState<Tool>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const prefsButton = useRef<HTMLButtonElement>(null);
  const toggle = (tool: Exclude<Tool, null>) => setOpen((current) => (current === tool ? null : tool));

  return (
    <div className="desk-tools">
      {!locked && (
        <button
          ref={searchButton}
          type="button"
          className="desk-tool"
          aria-haspopup="dialog"
          aria-expanded={open === 'search'}
          aria-label="Search the diary"
          title="Search the diary"
          onClick={() => toggle('search')}
        >
          <span className="desk-tool__disc">
            <Search aria-hidden strokeWidth={1.6} />
          </span>
          <span className="desk-tool__label">Search</span>
        </button>
      )}
      <button
        ref={prefsButton}
        type="button"
        className="desk-tool"
        aria-haspopup="dialog"
        aria-expanded={open === 'preferences'}
        aria-label="Preferences: light, sound and lock"
        title="Preferences"
        onClick={() => toggle('preferences')}
      >
        <span className="desk-tool__disc">
          <Settings2 aria-hidden strokeWidth={1.6} />
        </span>
        <span className="desk-tool__label">Preferences</span>
      </button>

      {open === 'search' && !locked && (
        <SearchSlip
          anchorRef={searchButton}
          onClose={() => setOpen(null)}
          flush={() => diary.current?.flush() ?? Promise.resolve(true)}
          onNavigate={(date) => {
            setOpen(null);
            diary.current?.goTo(date);
          }}
        />
      )}
      {open === 'preferences' && <PreferencesSlip anchorRef={prefsButton} onClose={() => setOpen(null)} onLockEnabled={onLockEnabled} />}
    </div>
  );
}
