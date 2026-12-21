import { useEffect, useState } from 'react';
import { initializeDatabase, type StartupReport } from '@/services/database/startup';

export type DatabaseStartupState =
  | { status: 'loading' }
  | { status: 'ready'; report: StartupReport }
  | { status: 'error'; message: string };

/** Runs database initialization once and exposes its progress to the UI. */
export function useDatabaseStartup(): DatabaseStartupState {
  const [state, setState] = useState<DatabaseStartupState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    initializeDatabase()
      .then((report) => {
        if (!cancelled) setState({ status: 'ready', report });
      })
      .catch((error: unknown) => {
        console.error('[memoirium] Database initialization failed', error);
        if (!cancelled) {
          const message = error instanceof Error ? error.message : 'Unknown database error.';
          setState({ status: 'error', message });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
