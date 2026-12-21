# store

Reserved for app-wide state, using **React context + hooks only** (no Redux/Zustand).

M3 did not need it. All diary state belongs to the book, so it lives in hooks owned by
`components/diary/Diary.tsx`: `useDiary`, `useBookmark` and `usePageTurn`. IndexedDB remains the
source of truth. Add a provider here (registered in `src/app/AppProviders.tsx`) only when a second,
separate part of the UI needs the same state, for example the settings controls in M4.
