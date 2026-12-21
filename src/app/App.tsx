import { useCallback, useEffect, useRef, useState } from 'react';
import { DeskEnvironment } from '@/components/atmosphere/DeskEnvironment';
import { DeskTools } from '@/components/desk/DeskTools';
import { Diary, type DiaryHandle } from '@/components/diary/Diary';
import { LockScreen } from '@/components/lock/LockScreen';
import { useDatabaseStartup } from '@/hooks/useDatabaseStartup';
import { useSettings } from '@/store/settings.context';

/**
 * The scene: a diary on a desk, with a magnifying glass and a note of preferences within reach.
 *
 * The PIN lock is a session state here: with a PIN set, the diary starts locked, asks for the
 * PIN when its clasp is touched, and locks again each time it is closed and fastened.
 */
export function App() {
  const database = useDatabaseStartup();
  const { ready, settings } = useSettings();
  const diaryRef = useRef<DiaryHandle>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [asking, setAsking] = useState(false);
  const [openWhenUnlocked, setOpenWhenUnlocked] = useState(false);

  // Until settings are read we do not know whether a PIN is set, so nothing opens.
  const locked = !ready || (settings.lock.enabled && !unlocked);

  useEffect(() => {
    if (openWhenUnlocked && !locked) {
      setOpenWhenUnlocked(false);
      diaryRef.current?.open();
    }
  }, [openWhenUnlocked, locked]);

  const onFastened = useCallback(() => {
    if (settings.lock.enabled) setUnlocked(false);
  }, [settings.lock.enabled]);

  return (
    <DeskEnvironment
      overlay={
        <>
          <DeskTools
            diary={diaryRef}
            locked={locked}
            onLockEnabled={() => setUnlocked(true)}
          />
          {asking && (
            <LockScreen
              hint={settings.lock.hint}
              onUnlocked={() => {
                setUnlocked(true);
                setAsking(false);
                setOpenWhenUnlocked(true);
              }}
              onCancel={() => setAsking(false)}
            />
          )}
          {database.status === 'error' && (
            <p role="status" className="storage-notice">
              This browser is not letting the diary keep its pages. Entries cannot be saved here.
            </p>
          )}
        </>
      }
    >
      <Diary ref={diaryRef} locked={locked} onLockedClasp={() => ready && setAsking(true)} onFastened={onFastened} />
    </DeskEnvironment>
  );
}
