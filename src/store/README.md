# store

App-wide state, using **React context + hooks only** (no Redux/Zustand). IndexedDB stays the
source of truth; providers are registered in `src/app/AppProviders.tsx`.

| File | Milestone | Role |
| --- | --- | --- |
| `settings.context.ts` | M4 | `SettingsStore` type and `useSettings()`: `{ ready, settings, update, reload }`. |
| `SettingsProvider.tsx` | M4 | Loads all settings once, saves changes through `updateSettings` (optimistic, reloads on failure). Used by the preferences, the atmosphere, the audio and the lock. |
| `audio.context.ts` | M4 | `useSound()`: a `play(effect)` function; silent by default (tests, no provider). |
| `AudioProvider.tsx` | M4 | Owns one `AudioEngine`: unlocks it on the first pointer/key gesture, mirrors the sound preferences into it, suspends while the tab is hidden, disposes on unmount. |

Book state (pages, drafts, bookmark, turning) still lives in hooks owned by `Diary.tsx`.
