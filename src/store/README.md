# store — M3

App-wide state uses **React context + hooks only** — no Redux/Zustand.

- `settings.store.ts` — `SettingsProvider` / `useSettings()`; loads via `settings.repository`, writes through on change.
- `diary.store.ts` — `DiaryProvider` / `useDiaryState()`; the currently open date and its entry.

Providers are registered in `src/app/AppProviders.tsx`. IndexedDB remains the source of truth;
these hold only what the current screen needs.
