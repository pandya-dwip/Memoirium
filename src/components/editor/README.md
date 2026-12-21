# components/editor

Writing on the page (M3). Every control is drawn as part of the page; choices open on a `PageSlip`
(`components/common`).

| File | Role |
| --- | --- |
| `DiaryEditor.tsx` | The writing itself: a chrome-free `<textarea>` in the handwriting font on the ruled lines, coloured by the page's ink. Read-only until the page's entry has loaded. Esc puts the pen down. |
| `MoodSelector.tsx` | The day's mood as a wax seal; a slip of 12 seals to press, change or lift. |
| `InkSelector.tsx` | The page's ink as a small bottle; a slip of four bottles. Also exports `InkBottle` (original SVG). |
| `SaveStatus.tsx` | Footer note: *saving…*, *saved*, or *not saved — try again*. Polite live region, no toasts. |
| `moods.ts` / `inks.ts` | Labels and symbols (Lucide icons) for each mood; labels and CSS colour tokens for each ink. |

State: `hooks/useDiary.ts` (drafts, loading, autosave). Styles: `src/styles/editor.css`.
