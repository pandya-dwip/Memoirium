# hooks

Hooks connect UI to services. Components never import `src/services/database/db.ts` directly.

| Hook | Milestone | Purpose |
| --- | --- | --- |
| `useDatabaseStartup.ts` | M1 | Opens IndexedDB and loads settings at startup. |
| `useDiary.ts` | M3 | Load / save the entry for a given date. |
| `useAutosave.ts` | M3 | Debounced `saveEntry()` (`APP_CONFIG.autosaveDelayMs`). |
| `useDiaryNavigation.ts` | M3 | Current date, previous/next, jump to date. |
| `useBookmark.ts` | M3 | Reads/writes `lastVisitedDate` (the ribbon). |
| `useAudio.ts` | M4 | Thin React wrapper around `audio.service`. |
