# hooks

Hooks connect UI to services. Components never import `src/services/database/db.ts` directly.

| Hook | Milestone | Purpose |
| --- | --- | --- |
| `useDatabaseStartup.ts` | M1 | Opens IndexedDB and loads settings at startup. |
| `useBookState.ts` | M2 | The book's phase machine: closed → unlocking → opening → open → closing → locking. Illegal events are ignored. |
| `useBookChoreography.ts` | M2 | Runs the clasp and cover sequences on MotionValues and reports each stage's end. Honours reduced motion. |
| `usePageTurn.ts` | M2 | Which spread is open and which leaf is turning; one turn at a time. |
| `useDiary.ts` | M3 | Load / save the entry for a given date. |
| `useAutosave.ts` | M3 | Debounced `saveEntry()` (`APP_CONFIG.autosaveDelayMs`). |
| `useDiaryNavigation.ts` | M3 | Current date, previous/next, jump to date. |
| `useBookmark.ts` | M3 | Reads/writes `lastVisitedDate` (the ribbon). |
| `useAudio.ts` | M4 | Thin React wrapper around `audio.service`. |
