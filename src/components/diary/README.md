# components/diary — M2

The physical book. Presentational only: state arrives via props/hooks.

- `Diary.tsx` — composes cover, pages and ribbon inside `.book-stage`.
- `DiaryCover.tsx` — leather cover; opening rotation (Framer Motion, `.book-leaf`).
- `BookClasp.tsx` — metal clasp and unlock interaction.
- `DiaryPages.tsx` / `DiaryPage.tsx` — the open spread and a single parchment page.
- `PageLines.tsx` — ruled lines (`.page-ruled`).
- `BookmarkRibbon.tsx` — ribbon marking the last visited date.
- `PageFlip.tsx` — page-turn animation between dates.
