# components/diary

The physical book (M2), holding real entries since M3. Physical state lives in hooks.

| File | Role |
| --- | --- |
| `Diary.tsx` | Composes the book; owns its phase, the open spread (by date), the bookmark and the entries (`useDiary`); keyboard (← → Esc, ignored while writing or in a slip); flushes saves before turning and closing. |
| `DiaryCover.tsx` | Front board hinged on the spine. Tooled leather outside; inside carries the left page. |
| `BookClasp.tsx` | Strap + engraved plate + turning boss, hinged at the fore-edge; also the cover's keeper. |
| `DiaryPages.tsx` | Everything that does not move as a whole: desk shadows, back board, spine, page edges, the two open pages, the gutter. |
| `DiaryPage.tsx` | One day's page: date heading (opens the almanac), ink bottle and mood seal, the writing, footer with day of year and save note. Writable when given `actions`; otherwise a picture of the page (turning leaf, cover). |
| `PageLines.tsx` | The writing as a picture, with the editor's exact metrics. |
| `PageFlip.tsx` | One turning leaf (front = right page, back = left page), mounted for a single turn. |
| `BookmarkRibbon.tsx` | Silk ribbon from the head of the spine: lies across the marked spread or tucks between leaves. |
| `Ornaments.tsx` | Original inline-SVG artwork: flourishes, gilt corners, medallion, brass corners, clasp parts. |
| `diary.motion.ts` | Shared timings, easings and resting angles. |

State and motion: `hooks/useBookState.ts` (phase machine), `hooks/useBookChoreography.ts`
(clasp/cover sequences on MotionValues), `hooks/usePageTurn.ts` (spread + turning leaf).
Styles: `src/styles/diary.css` (geometry, layering order and surfaces are documented at its top).

Writing controls live in `components/editor`, the almanac in `components/navigation`.
