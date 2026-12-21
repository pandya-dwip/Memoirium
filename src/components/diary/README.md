# components/diary

The physical book (M2). Presentational components; physical state lives in hooks.

| File | Role |
| --- | --- |
| `Diary.tsx` | Composes the book; owns its phase and the open spread; keyboard (← → Esc). |
| `DiaryCover.tsx` | Front board hinged on the spine. Tooled leather outside; inside carries the left page. |
| `BookClasp.tsx` | Strap + engraved plate + turning boss, hinged at the fore-edge; also the cover's keeper. |
| `DiaryPages.tsx` | Everything that does not move as a whole: desk shadows, back board, spine, page edges, the two open pages, the gutter. |
| `DiaryPage.tsx` / `PageLines.tsx` | One parchment page: dated header, mood-seal space, ruled lines, numbered footer. |
| `PageFlip.tsx` | One turning leaf (front = right page, back = left page), mounted for a single turn. |
| `BookmarkRibbon.tsx` | Silk ribbon from the head of the spine: lies across the marked spread or tucks between leaves. |
| `Ornaments.tsx` | Original inline-SVG artwork: flourishes, gilt corners, medallion, brass corners, clasp parts. |
| `diary.motion.ts` | Shared timings, easings and resting angles. |
| `sample-pages.ts` | **M2 demo content only**: replaced by IndexedDB entries in M3. |

State and motion: `hooks/useBookState.ts` (phase machine), `hooks/useBookChoreography.ts`
(clasp/cover sequences on MotionValues), `hooks/usePageTurn.ts` (spread + turning leaf).
Styles: `src/styles/diary.css` (geometry, layering order and surfaces are documented at its top).

Still to come here: date-based content and editing (M3, `components/editor`), persisted bookmark (M3).
