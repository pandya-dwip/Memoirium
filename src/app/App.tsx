import { DeskEnvironment } from '@/components/atmosphere/DeskEnvironment';
import { Diary } from '@/components/diary/Diary';
import { useDatabaseStartup } from '@/hooks/useDatabaseStartup';

/**
 * The scene: a diary on a desk. The local database is opened at startup so later milestones
 * can read entries immediately; if storage is unavailable the reader is told, quietly.
 */
export function App() {
  const database = useDatabaseStartup();

  return (
    <DeskEnvironment>
      <Diary />
      {database.status === 'error' && (
        <p role="status" className="storage-notice">
          This browser is not letting the diary keep its pages. Entries cannot be saved here.
        </p>
      )}
    </DeskEnvironment>
  );
}
