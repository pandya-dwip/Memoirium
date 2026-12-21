# components/navigation

| File | Role |
| --- | --- |
| `DatePicker.tsx` | The almanac: a calendar slip opened from a page's date. Monday-first month grid, a dot on days with writing, today ringed, future days shown but not selectable, **Today** shortcut. Keyboard: arrows (day/week), PageUp/PageDown (month), Home/End, Enter, Esc. Choosing a day turns the book there; it never creates an entry. |

Previous/next is the page turn itself (page corners, ← →) in `components/diary/Diary.tsx`.
