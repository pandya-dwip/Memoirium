# public/assets

Static files served unchanged at `/assets/...`. Code references them only through
`ASSETS` / `assetUrl()` in `src/services/assets/asset.manifest.ts` — add the manifest entry first.

| Folder | Contents | Format |
| --- | --- | --- |
| `textures/wood` | Desk surface | `.webp` (generated) |
| `textures/leather` | Diary cover, clasp strap | `.webp` (generated) |
| `textures/parchment` | Page paper | `.webp` (generated) |
| `decorations` | Raster decorations, if ever needed (M4 effects). The clasp, corners and ribbon are inline SVG/CSS components. | `.svg` / `.webp` |
| `fonts` | Display / handwriting / body fonts (see `src/styles/typography.css`) | `.woff2` |
| `sounds/sfx` | Book open, clasp unlock, page turn, pen writing | `.ogg` + `.mp3` |
| `sounds/ambient` | Looping room ambience | `.ogg` + `.mp3` |

Textures are generated, not hand-edited: edit the procedural SVG in `assets-src/textures/` and run
`npm run textures` (it uses your installed Chrome/Edge; set `CHROME_PATH` if it is elsewhere).
Do not use filter-based SVGs directly as CSS backgrounds: browsers re-run the filters on every repaint.

Naming: kebab-case, `<subject>-<variant>.<ext>` (e.g. `page-turn-02.ogg`).
Only add assets you have the licence to redistribute; record the source and licence in [CREDITS.md](CREDITS.md).
