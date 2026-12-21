# hooks

Hooks connect UI to services. Components never import `src/services/database/db.ts` directly.

| Hook | Milestone | Purpose |
| --- | --- | --- |
| `useDatabaseStartup.ts` | M1 | Opens IndexedDB and loads settings at startup. |
| `useBookState.ts` | M2 | The book's phase machine: closed → unlocking → opening → open → closing → locking. Illegal events are ignored. |
| `useBookChoreography.ts` | M2 | Runs the clasp and cover sequences on MotionValues and reports each stage's end. Honours reduced motion. |
| `usePageTurn.ts` | M2, M3 | Which spread is open (by date; left = even day number) and which leaf is turning; turns of two days, jumps, placing at the bookmark; never past today's spread. |
| `useDiary.ts` | M3, M4 | Pages by date: loads entries and photo thumbnails on demand, keeps drafts in memory, edits words, mood, ink and special status, adds/removes photos, saves through the autosaver. |
| `useAutosave.ts` | M3 | Owns one `EntryAutosaver` (per-date debounce, ordered writes); flushes on `pagehide` / hidden tab / unmount, guards `beforeunload`. |
| `useBookmark.ts` | M3 | Reads/writes `lastVisitedDate` (the ribbon). |
| `useMonthMarks.ts` | M3, M4 | Days with writing and special memories in a month, for the almanac. |
| `useOverflow.ts` | M3 | Whether a page's writing runs past its visible lines (the fade and *continues* note). |
| `useAtmosphere.ts` | M4 | The time of day to show: the chosen period, or the clock's (updated at each boundary and on focus/visibility). |
