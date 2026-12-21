# hooks

Hooks connect UI to services. Components never import `src/services/database/db.ts` directly.

| Hook | Milestone | Purpose |
| --- | --- | --- |
| `useDatabaseStartup.ts` | M1 | Opens IndexedDB and loads settings at startup. |
| `useBookState.ts` | M2 | The book's phase machine: closed → unlocking → opening → open → closing → locking. Illegal events are ignored. |
| `useBookChoreography.ts` | M2 | Runs the clasp and cover sequences on MotionValues and reports each stage's end. Honours reduced motion. |
| `usePageTurn.ts` | M2, M3 | Which spread is open (by date; left = even day number) and which leaf is turning; turns of two days, jumps, placing at the bookmark; never past today's spread. |
| `useDiary.ts` | M3 | Pages by date: loads entries on demand, keeps drafts in memory, edits a page's words, mood and ink, and saves through the autosaver. |
| `useAutosave.ts` | M3 | Owns one `EntryAutosaver` (per-date debounce, ordered writes); flushes on `pagehide` / hidden tab / unmount, guards `beforeunload`. |
| `useBookmark.ts` | M3 | Reads/writes `lastVisitedDate` (the ribbon). |
| `useMonthEntryDates.ts` | M3 | Dates with writing in a month, for the almanac (index keys only). |
| `useOverflow.ts` | M3 | Whether a page's writing runs past its visible lines (the fade and *continues* note). |
| `useAudio.ts` | M4 | Thin React wrapper around `audio.service`. |
