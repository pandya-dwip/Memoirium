# public/assets

Static files served unchanged at `/assets/...`. Code references them only through
`ASSETS` / `assetUrl()` in `src/services/assets/asset.manifest.ts` — add the manifest entry first.

| Folder | Contents | Format |
| --- | --- | --- |
| `textures/wood` | Desk surface | `.webp` |
| `textures/leather` | Diary cover | `.webp` |
| `textures/parchment` | Page paper | `.webp` |
| `decorations` | Clasp, ribbon, corner ornaments, magical effects | `.svg` / `.webp` |
| `fonts` | Display / handwriting / body fonts (see `src/styles/typography.css`) | `.woff2` |
| `sounds/sfx` | Book open, clasp unlock, page turn, pen writing | `.ogg` + `.mp3` |
| `sounds/ambient` | Looping room ambience | `.ogg` + `.mp3` |

Naming: kebab-case, `<subject>-<variant>.<ext>` (e.g. `page-turn-02.ogg`).
Only add assets you have the licence to redistribute; record the source and licence in `CREDITS.md` here.
