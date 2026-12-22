# MEMOIRIUM

*An ancient, leather-bound diary that lives only on your device.*

MEMOIRIUM is a personal digital diary designed to feel like writing in a magical antique book:
a diary resting on a wooden desk, a brass clasp, a cover that swings open, parchment pages,
handwritten ink, a silk bookmark ribbon and the quiet sounds of a candlelit room.
You write one page per day for your thoughts, feelings and memories, and mark special memories to return to.

> **Private by design.** MEMOIRIUM has **no backend, no accounts and no cloud sync**.
> Every entry, photograph and setting is stored in your browser's IndexedDB on your own device,
> and nothing is sent over the network. Your data leaves the device only when you export a backup yourself.

**Current status:** M5 — Backup & Polish (complete). The diary opens where the ribbon was left.
You write on its pages, one page per day, with a mood and an ink for each day, add photographs,
mark special memories, and search everything you have written. The room follows the time of day,
the book makes quiet sounds, an optional PIN keeps it closed, and the archive makes and restores
backup files. It works fully offline once loaded.

## Using the diary

| Do this | What happens |
| --- | --- |
| Click the brass clasp (or focus it and press Enter) | The boss turns, the strap swings off over the fore-edge, and the cover opens around the spine. |
| Click anywhere on the ruled lines of a page | Write. The text is set in handwriting on the rules and saved a moment after you pause. |
| Click the ink bottle in a page's corner | Choose the ink for that day: Classic Black, Royal Blue, Dark Brown or Vintage Red. New pages start with the last ink you chose. |
| Click the wax-seal outline | Press a seal for the day's mood (12 moods), change it, or lift it. |
| Click a page's date | The almanac opens. Choose any day up to today. Days with writing have a red dot, special memories a small star; **Today** returns to today. |
| Click a page's dog-eared bottom corner, or press **→** / **←** (when not writing) | A leaf turns two days forward or back. |
| Press **Esc** while writing | Puts the pen down (leaves the page). Pressing **Esc** again closes the diary. |
| Click the strap lying on the desk | The diary closes and the clasp fastens. |
| Click the paper clip by the ink bottle, or drop image files on a page | Photographs (JPEG, PNG, WebP, GIF, AVIF; up to 12 a day) are tucked into the page as prints. Very large images are scaled down to 2560 px. Anything else gets a short note on the page saying why. |
| Click a print | The photograph is held up to the light. **←** / **→** move between the day's photographs, **Esc** puts it back. *Remove photograph…* asks once more, then removes only the photograph. |
| Click the star in the flourish under a page's date | The day becomes a **special memory**: a gilt frame, a star in the almanac, and an optional title. Click again to unmark. |
| Click the brass magnifier (top left) | A search slip. Type words (all must appear, partial words match, any case) or a "phrase in quotes". Click a result to open that day. |
| Click the archive (top left) | Make a backup file, choose how often to be reminded, or restore from a backup (see *Backup and restore*). A small dot on the archive means a backup is due. |
| On a phone held upright | You read close to the book: one page fills the screen and the other page's edge peeks in. Swipe, or tap the other page, to move across the spread; swipe again at the edge to turn the leaf. |
| Click the preferences button (top left) | Choose the light (by the clock, or morning / afternoon / evening / night), turn book sounds, the pen and ambience (rain, wind, fireplace, night) on or off with their own volumes, and set, change or remove a PIN. |

The footer shows the day of the year and a quiet *saving… / saved* note. If a save fails, the
words stay on the page and the note becomes *not saved — try again*.

Clicks and keys pressed while something is moving are ignored. With the system's "reduce
motion" setting on, every movement completes instantly.

Sounds start only after your first click or key press, at a modest volume, and pause while the
tab is hidden. Book sounds are on by default; the pen and ambience are off until you choose them.

> **About the PIN.** The PIN is an **app lock, not encryption**. It keeps MEMOIRIUM closed until the
> PIN is entered, but your entries and photographs stay stored in this browser's IndexedDB as
> plain data. Anyone with access to your device's browser profile and developer tools could read
> them. Only a salted PBKDF2 hash of the PIN is stored, never the PIN. Setting, changing or removing
> a PIN never changes your diary. After five wrong PINs, attempts pause for 30 seconds, then longer
> (up to 15 minutes), even across reloads. A forgotten PIN cannot be recovered from the app.

---

## Technology stack

| Concern | Choice |
| --- | --- |
| UI | React 19 (function components) |
| Language | TypeScript 5.8, `strict` + `noUncheckedIndexedAccess` |
| Build / dev server | Vite 6 |
| Styling | Tailwind CSS 4 (CSS-first `@theme` tokens) |
| Animation | Framer Motion 12 |
| Persistence | IndexedDB via Dexie.js 4 |
| Icons | Lucide React |
| Quality | ESLint 9 (flat config, typescript-eslint, react-hooks), Vitest + fake-indexeddb |

No state-management library, no backend and no auth library is used: React context and hooks
cover the app's state, and IndexedDB is the single source of truth.

## Installation

Requirements: **Node.js 22.12+** (developed on Node 24.16) and npm 10+. The app runs on Node 20 too, but the test runner (Vitest 5) needs Node 22.12 or later.

```bash
git clone <your-repo-url> memoirium
cd memoirium
npm install
npm run dev
```

Open the URL Vite prints (default `http://localhost:5173`).

For production: `npm run build`, then serve `dist/` from any static host (or `npm run preview` to
try it locally at `http://localhost:4173`). There is no server-side code and no environment
configuration. Note that data belongs to the address it was written at, so keep the same URL.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server with hot reload. |
| `npm run build` | Type-check, then build the production bundle into `dist/`. |
| `npm run preview` | Serve the built `dist/` locally to check the production build. |
| `npm run lint` | Run ESLint over the project. |
| `npm run typecheck` | Run the TypeScript compiler without emitting files. |
| `npm test` | Run the Vitest suite (database, migrations, autosave, backup/restore, search, lock, audio, utilities). |
| `npm audit` | Check dependencies for known vulnerabilities. |
| `npm run textures` | Re-render the WebP textures from their SVG sources (needs a local Chrome/Edge). |

The production build is static files. It can be served from any static host or opened offline;
it never calls a server.

## Folder structure

```text
memoirium/
├── public/
│   ├── assets/              Static media served at /assets (see public/assets/README.md)
│   │   ├── textures/{wood,leather,parchment}/
│   │   ├── fonts/
│   │   └── decorations/     clasp, ribbon, corners, magical effects
│   └── favicon/
├── assets-src/textures/     Procedural SVG sources for the textures (`npm run textures`)
├── scripts/                 build-textures.mjs
├── src/
│   ├── app/                 App shell: App.tsx, AppProviders.tsx, app.config.ts (static config + default settings)
│   ├── components/
│   │   ├── diary/           The book: cover, clasp, pages, ribbon, page flip, ornaments
│   │   ├── editor/          Writing surface, mood seal, ink bottles, save note
│   │   ├── navigation/      The almanac (date picker)
│   │   ├── atmosphere/      Desk and lighting by time of day
│   │   ├── memories/        Photographs (stack, viewer) and the special-memory mark
│   │   ├── desk/            Desk tools: search slip, preferences slip
│   │   ├── lock/            Lock screen and PIN field
│   │   └── common/          Shared pieces (ErrorBoundary, PageSlip)
│   ├── hooks/               Bridges between UI and services (see hooks/README.md)
│   ├── services/
│   │   ├── database/        Dexie database, repositories (entries, photos, search, settings), errors, startup
│   │   ├── diary/           Autosave scheduler (EntryAutosaver)
│   │   ├── assets/          Asset manifest and URL helper
│   │   ├── photos/          Validating, orienting, scaling and thumbnailing images
│   │   ├── search/          Query parsing, matching and excerpts
│   │   ├── atmosphere/      Time-of-day periods and the clock that follows them
│   │   ├── audio/           Synthesised book sounds and ambience (Web Audio)
│   │   ├── lock/            PIN hashing, verification and throttling
│   │   └── backup/          Backup file format, export, validation, restore planning and import, reminders
│   ├── store/               App-wide React context: settings, sound
│   ├── types/               Domain types: diary, mood, settings
│   ├── utils/               Pure helpers: dates, validation, formatting
│   ├── styles/              globals.css (tokens) · typography.css · atmosphere.css · diary.css · editor.css · memories.css · desk.css · animations.css
│   └── main.tsx
├── tests/                   Vitest suites (run against a spec-compliant in-memory IndexedDB)
├── index.html · vite.config.ts · tsconfig.json · eslint.config.js
```

Several folders have a short `README.md` describing what they hold (e.g. `services/backup/`,
`services/audio/`, `hooks/`, each `components/*` folder).

### Architectural rules

- **Layers point one way:** components → hooks → services → `db`. UI code never imports `db.ts`.
- **Repositories own persistence rules:** ids, timestamps, validation and date uniqueness live in
  `services/database/*.repository.ts`, not in components.
- **Types are the contract:** `src/types` is shared by every layer; moods and ink colours are
  closed unions validated on write.
- **Design tokens, not literals:** colours, fonts, shadows and timings come from the CSS tokens.
- **Path alias:** `@/` maps to `src/` (configured in `vite.config.ts` and `tsconfig.json`).

## Design system

Defined in `src/styles/` with Tailwind 4 `@theme` tokens. Each token is both a CSS variable and a utility class.

- **Palette** (Tailwind's default colours are disabled so only these exist):
  `umber` (deep antique brown), `leather`, `parchment`, `ivory`, `gold` (antique gold),
  `bronze` (muted bronze), `ink-*` (writing inks: classic-black, royal-blue, dark-brown, vintage-red; plus `ink-sepia` for printed dates),
  `ribbon`, `candle` (candlelight). For example: `bg-parchment-100 text-ink-sepia`.
- **Typography:** three roles, `font-display` (decorative serif: headings and dates),
  `font-hand` (handwriting: diary text) and `font-body` (readable serif: secondary text).
  Each role is a single `@font-face` family (`Memoirium Display`/`Hand`/`Body`) in
  `typography.css`. Today they resolve to fonts already installed on the device. To adopt a
  real font, drop the `.woff2` into `public/assets/fonts/` and change one `src:` line.
- **Surfaces:** `.leather` and `.parchment` layer the generated textures (WebP files in
  `public/assets/textures`) under lighting gradients. Ornaments and metalwork are inline SVG
  (`components/diary/Ornaments.tsx`), so they stay sharp at any size and use the palette.
- **Motion** (`animations.css`, `components/diary/diary.motion.ts`, `AppProviders`): duration and
  easing tokens, ambient keyframes (clasp glint, dust motes), and reduced-motion support in both
  CSS and Framer Motion (`MotionConfig reducedMotion="user"`; the book's own sequences check
  `useReducedMotion()` too).

## The physical diary (M2)

### Geometry

`src/styles/diary.css` derives one unit, `--u`, from the viewport. The book, with the released
strap on the desk and the ribbon tail, is 66 × 41.5 units, so it always fits without cropping or
horizontal scrolling. Inside the book `1em = --u`, so text, ornaments and shadows scale together.
A page is 24 × 33 units, about a diary's 1 : 1.375 ratio.

### Layering

The book container has `perspective` but is not `preserve-3d`. The cover, the turning leaf and
the clasp rotate in true 3D (each with its own `preserve-3d` front and back faces), and the
browser then paints them in plain `z-index` order. That gives:
- no z-fighting between coplanar pages;
- no clipping against the desk when the cover dips a little past flat;
- a stacking order fixed in one place. The order is listed at the top of `diary.css`.

### State and choreography

```
closed ─click clasp─▶ unlocking ─strap released─▶ opening ─cover landed─▶ open
  ▲                                                                       │
  └─clasp fastened── locking ◀──cover closed── closing ◀──clasp / Esc─────┘
```

`useBookState` is a pure transition table: events from the wrong phase, such as a click
mid-animation or a stale animation callback, are ignored. `useBookChoreography` holds every
moving value as a Framer Motion `MotionValue` and runs one sequence per phase:

- **Unlock (≈1.45 s):** the plate dips as it is pressed, the boss turns 90°, then the strap
  swings 174° around the fore-edge onto the desk.
- **Open (≈1.9 s):** the cover rotates 0° → −180° about its spine edge, dips 2.5° past flat and
  settles back. One value, the opening progress, drives everything else:
  - the book slides from "closed book centred" to "spine centred";
  - the outside of the cover darkens as it turns from the light and the inside brightens;
  - the lifting cover throws a shadow over the pages;
  - the board's shadow grows on the desk and the binding's fold shadow appears.
- **Close and lock:** the same in reverse (≈1.45 s), then the strap folds back (0.8 s) and the
  boss turns to lock (0.35 s).

The left page travels with the cover, which carries it on its inside face. When the cover lands,
an identical flat page takes its place, so the open spread renders crisply without 3D transforms.

### Page turning

`usePageTurn` keeps the open spread and at most one turning leaf. `PageFlip` mounts for one turn.
- **The leaf:** it hinges at the gutter and rotates 0° → −180° (forward) or back, with the
  right-hand page on its front and the next left-hand page on its back.
- **The pages beneath:** the static pages already show what the leaf reveals
  (`resolveTurnLayout`), so the wrong content never flashes.
- **Movement and light:** during the turn the leaf rises toward the reader, darkens as it faces
  away from the light, and casts a moving shadow on the page beneath it.
- **Performance:** all of this runs on one `MotionValue`, so React does not re-render mid-turn.

### Performance notes

- Animated values never go through React state. Transforms and opacities are written by Framer
  Motion directly, and elements whose opacity changes have their own compositor layer (`will-change`).
- Textures are pre-rendered WebP files. Using the SVG filters directly as CSS backgrounds made
  Chrome re-run them on every repaint, which caused visible stalls.
- The ambient motes (8) and the clasp's occasional glint are CSS keyframes on transform, opacity
  and background-position only.

### Assets

All artwork is original to the project and generated or drawn in code. See
[public/assets/CREDITS.md](public/assets/CREDITS.md).

## Writing and diary management (M3)

### Pages and dates

Each page is one calendar day (local `YYYY-MM-DD`). A spread shows two consecutive days, with the
earlier day on the left, and a turn moves two days. Spreads start on even day numbers since
1970-01-01 (`spreadStartFor`), so a date is always on the same side of the book however you reach
it. Day numbers are computed in UTC from the date's Y/M/D, so daylight-saving changes cannot shift
the pairing.

- **The future:** the book goes no further than the spread holding today. If today is a left page,
  tomorrow shows on the right as *"This day is still to come"* and cannot be written on or chosen
  in the almanac.
- **Empty days:** an empty day is clean parchment. Opening a page, or choosing a day in the almanac,
  never creates an entry. An entry exists only once there are words or a mood. Erasing a page back
  to nothing (no words, no mood) removes its entry.

### Writing and autosave

The page itself is the editor: a `<textarea>` with no chrome, in the handwriting font, with the
ruled lines in its own background (`background-attachment: local`, so the rules scroll with the
text). Native editing, selection, clipboard and undo all work. Pasted text arrives as plain text.
The turning leaf and the inside of the cover show the same text through `PageLines`, with the
same metrics.

Autosave (`services/diary/autosave.service.ts`, used through `useAutosave` and `useDiary`):

- Each date has its own debounce (`APP_CONFIG.autosaveDelayMs`, 800 ms), so a write happens when
  you pause, not on every keystroke.
- Writes for a date run one at a time and always send the **latest** draft, so an older save can
  never land after a newer one. Content, mood and ink are saved together in one transaction
  (`syncEntry`).
- Pending writes are flushed before a page turn, a jump, closing the diary, and when the tab is
  hidden or closed (`visibilitychange` / `pagehide`). If unsaved words remain, `beforeunload`
  asks for confirmation.
- Drafts stay in memory per date, so turning away before a save finishes loses nothing.
- A page is read-only until its stored entry has loaded, so typing can never race the load.
- If a save fails, the draft is kept, the footer offers *try again*, and the next keystroke
  retries as well.

### A full page

A page has about 14 visible ruled lines. Longer entries are kept in full: the page scrolls inside
its writing area, the last visible line fades into the paper, and a pencilled *continues ↓*
appears. Text never overlaps the header, the mood seal, the footer or the corners, and long
words wrap.

### Bookmark

The ribbon is the reader's place, stored as the `lastVisitedDate` setting. It moves when you turn,
jump, or start writing on a page. When the diary opens, even after a browser restart, it opens at
that spread, and the clasp only responds once the bookmark has been read.

## Memories, atmosphere and personalization (M4)

### Photographs

A photograph is checked (type, size up to 30 MB, not empty) and decoded with
`createImageBitmap` (EXIF orientation applied). A 360 px WebP thumbnail (JPEG fallback) is made
on an `OffscreenCanvas` (or canvas). The original is kept unless its long edge is over 2560 px or
it is over 6 MB; then it is re-encoded at 2560 px. GIFs are kept as they are. Images are stored as
**`Blob`s in IndexedDB, never as base64**, in two tables: `photos` (metadata and the small
thumbnail) and `photoBlobs` (the full image), so pages load thumbnails without reading full
images. The entry's `photos` array holds the ids in order.

Adding runs in one transaction over `entries`, `photos` and `photoBlobs`, creating the day's entry
if needed. Removing deletes the photo and its blob and drops its id from the entry. **It never
deletes the entry**, even if the entry has no words left. Writing and autosave never touch
photographs. Thumbnails are shown through object URLs that are revoked when a page unloads; the
viewer reads the full image only when opened and revokes its URL when it moves on or closes. A
missing full image falls back to the thumbnail with a note.

### Special memories

`isSpecialMemory` and `specialTitle` are part of the page's draft and saved by autosave like the
words. A special day gets a gilt frame and a star in its header flourish. The almanac marks it with
a small star, separate from the red dot for written days.

### Search

`searchEntries()` scans saved entries (text only; photo tables are never read), newest first.
Case and accents are ignored. Unquoted words must all appear and match inside longer words;
"quoted text" must appear as written, with any spacing or line breaks between its words. Results
show the date, the special title, and an excerpt with the matches highlighted. Search reads only
**saved** content: the diary flushes pending autosaves before each search, so it reflects the
latest edits. It never writes.

### Time of day

Morning 05:00–11:00, afternoon 11:00–17:00, evening 17:00–21:00, night 21:00–05:00, local time.
`AtmosphereClock` sets one timer for the next boundary and rechecks when the tab becomes visible or
focused (after sleep or a timezone change). The room's light layers cross-fade on opacity only.
A manual choice is saved in `settings.atmosphere`. The pages are never darkened, so text contrast
is the same at every hour.

### Sound

All sounds are synthesised with the Web Audio API (`services/audio/audio.service.ts`): no audio
files, no libraries. See `src/services/audio/README.md` for buses, fades and voice handling.

### PIN lock

`services/lock/lock.service.ts`: PBKDF2-SHA-256, 600,000 iterations, a 16-byte random salt per PIN,
constant-time comparison, wrong attempts counted in `settings.lockAttempts`. While locked, the
diary loads no pages, holds no drafts, and the search is hidden. Fastening the clasp locks it again.
This is an app lock, not encryption (see *About the PIN* above).

## Database architecture

One IndexedDB database, **`memoirium`**, managed by Dexie (`src/services/database/db.ts`).

| Table | Primary key | Indexes | Purpose |
| --- | --- | --- | --- |
| `entries` | `id` (UUID) | **`&date` (unique)**, `mood`, `updatedAt` | One diary entry per calendar day |
| `settings` | `key` | — | Key/value preferences, one row per setting |
| `photos` | `id` (UUID) | `date`, `createdAt` | Photo metadata and the thumbnail `Blob` (M4) |
| `photoBlobs` | `id` (same as the photo) | — | The full image `Blob` (M4) |

### Diary entries

```ts
interface DiaryEntry {
  id: string;              // UUID
  date: string;            // 'YYYY-MM-DD' (local calendar day), UNIQUE
  content: string;
  mood: Mood | null;       // 'happy' | 'excited' | 'grateful' | 'peaceful' | 'sad' | 'angry' | 'confused'
                           // | 'nostalgic' | 'anxious' | 'hopeful' | 'loved' | 'tired'
  inkColor: InkColor;      // 'classic-black' | 'royal-blue' | 'dark-brown' | 'vintage-red'
  photos: string[];        // photo ids, in order (M4)
  isSpecialMemory: boolean;
  specialTitle: string | null;   // optional title of a special memory, ≤ 60 characters (M4)
  createdAt: string;       // ISO-8601
  updatedAt: string;       // ISO-8601
}
```

**One entry per date** is enforced twice. The unique `&date` index makes IndexedDB itself reject
a second row for the same day, and the repository converts that into a `DuplicateEntryError`.
`saveEntry()` and `syncEntry()` read and write inside a single transaction. Autosave uses
`syncEntry()`, so it can never create a duplicate. An update keeps the entry's `id` and `createdAt`
and refreshes `updatedAt`.

An entry is kept while it has words, a mood, special status or photographs; `syncEntry` removes
it only when all of these are gone.

`isSpecialMemory` is not indexed because IndexedDB cannot index boolean values. Filtering
special memories is done in memory, which is fast at diary scale.

Repository API (`diary.repository.ts`): `getEntryByDate`, `getEntriesByDates` (a spread at once),
`createEntry`, `updateEntry`, `saveEntry` (upsert), `syncEntry` (autosave: upsert, no-op if unchanged,
delete if blank), `deleteEntry`, `listEntriesInRange`, `listEntryDates`, `listEntryDatesInRange`
(index-only), `listEntryMarksInRange` (written and special days, for the almanac), `listAllEntries`, `countEntries`.
Photographs: `photo.repository.ts` (`addPhoto`, `removePhoto`, `listPhotosByDates`, `getPhotoImage`, `countPhotos`).
Search: `search.repository.ts` (`searchEntries`). All inputs are validated (`utils/validation.utils.ts`). Invalid dates such as
`2025-02-30` and unknown moods or inks raise a `ValidationError`.

### Settings

```ts
interface AppSettings {
  lastVisitedDate: string | null;   // where the bookmark ribbon sits
  soundEffectsEnabled: boolean;
  effectsVolume: number;            // 0–1
  penSoundEnabled: boolean;
  ambientAudioEnabled: boolean;
  ambientSound: 'rain' | 'wind' | 'fireplace' | 'night';
  ambientVolume: number;            // 0–1
  selectedInkColor: InkColor;
  atmosphere: 'auto' | 'morning' | 'afternoon' | 'evening' | 'night';
  lock: { enabled; passphraseHash; salt; iterations; hint };   // only a salted PBKDF2 hash is stored
  lockAttempts: { failures; lockedUntil };
  reducedMotion: boolean;
}
```

Settings are stored one row per key, and missing keys fall back to `DEFAULT_SETTINGS`
(`app/app.config.ts`). Adding a preference later needs no migration. API (`settings.repository.ts`):
`getSetting`, `setSetting`, `getAllSettings`, `updateSettings`, `resetSettings`.

### Schema changes

Add a new `this.version(n).stores({...})` block (with an `.upgrade()` if data must move). Never
edit an existing version.

- **v1 (M1):** the initial schema.
- **v2 (M3):** same tables and indexes. The upgrade maps the M1 moods and inks to the M3
  vocabulary (e.g. `reflective` → `nostalgic`, `iron-gall` → `classic-black`; see `LEGACY_MOOD_MAP`
  and `LEGACY_INK_MAP`), including the saved `selectedInkColor`. Unknown values become no mood and
  Classic Black, so no entry is lost.
- **v3 (M4):** adds the `photos` and `photoBlobs` tables. The upgrade gives every entry
  `specialTitle: null` (and an empty `photos` array if missing), and moves the old `volume`
  setting to `effectsVolume`. Entries and settings are otherwise untouched.
- **M5 adds no schema version.** Backup status and reminder preferences are new settings keys,
  which fall back to defaults, so no migration is needed. v3 is the current schema.

Images are stored as `Blob`s. Where a browser refuses Blobs in IndexedDB (some WebKit builds),
the same bytes are stored as `{ bytes: ArrayBuffer, type }` instead (`database/images.ts`, probed
once); every reader accepts both forms, and backups move freely between the two.

## Local storage: what this means for you

- Data is stored **per browser and per site origin**. Opening the app in another browser, another
  profile, or from a different URL/port shows a separate, empty diary.
- Clearing the browser's site data for MEMOIRIUM **deletes your diary**. Private/incognito windows
  discard everything when closed.
- Browsers may evict storage under severe disk pressure. The archive shows how much space the
  diary uses and can ask the browser for persistent storage (`navigator.storage.persist()`);
  the browser decides. **Regular backup files are the only real protection.**

## Backup and restore (M5)

Code: `src/services/backup/` (see its README), UI: `components/desk/ArchiveSlip.tsx` and `RestoreSheet.tsx`.

- **The file** is one JSON document (`memoirium-backup-YYYY-MM-DD.json`) holding every entry,
  every photograph (original and thumbnail, Base64) and the preferences. It is **not encrypted**:
  anyone with the file can read the diary. Keep it somewhere private.
- **Never in a backup:** the PIN, its hash and salt, failed-attempt counts, and backup status. A
  restored diary keeps the PIN (or no PIN) of the browser it is restored into.
- **Integrity:** each image carries a SHA-256 of its bytes, and a manifest SHA-256 covers all other
  content. Restoring checks every hash, type, date and limit first; a damaged, truncated, edited or
  unknown-version file is refused and nothing changes. The checksums detect accidents, not
  tampering: they are not a signature.
- **Saving:** Chromium browsers show a save dialog (`showSaveFilePicker`), so "saved" means written.
  Firefox and Safari download the file; the app can only say it was handed to the browser.
- **Restore is always reviewed first.** The sheet shows what the file holds and how it compares:
  - **Add to this diary (merge):** days only in the backup are added; identical days are skipped;
    for days that differ you choose to keep this diary's page, use the backup's page, or keep both
    writings (the backup's words added below, under a dated line). Nothing is removed; preferences stay. Photographs already present
    (same image bytes) are not added twice.
  - **Replace this diary:** everything is removed and the backup takes its place, with its
    preferences. It needs a confirmation tick, and offers to save a backup of the current diary first.
  - Either way it runs in **one IndexedDB transaction**: if anything fails, the diary is exactly as before.
- **Other tabs:** restoring is refused while MEMOIRIUM is open in another tab or window of the
  same browser (a `BroadcastChannel` roll call), because that tab could later save its old pages
  over the restored diary.
- **Reminders:** weekly, monthly (default) or never. When no backup file has been made for that
  long, a quiet note appears on the desk (never while writing); it can be snoozed.

## Accessibility and small screens (M5)

- Everything works from the keyboard: Tab order follows reading order (left page, then right page,
  then the ribbon, clasp and desk tools); slips and dialogs take focus and return it on Esc.
- Controls have names that include their visible text (WCAG 2.5.3); colour contrast is checked
  with axe-core in every state the app has (closed, open, slips, viewer, restore, lock).
- With the system's reduced-motion setting, the book's movements complete instantly and the
  ambient motes stay still.
- **Phones held upright** (≤ 640 px wide, portrait) use *close reading* (`diary.css`): the book is
  drawn about 2.5× larger and the scene pans to the page in view, so the handwriting stays near
  14 px instead of shrinking the whole spread to fit. Tablets and wider screens show the full spread.

## Browser compatibility

Checked with an automated end-to-end suite (writing, autosave, moods, inks, almanac, turning,
bookmark, photos and viewer, search, preferences, PIN, backup, merge/replace restore, corrupted
files, other-tab guard, axe, keyboard order, reduced motion, console errors) on desktop
**Chrome**, **Edge**, **Firefox** and **Playwright WebKit** on Windows.

- **Safari has not been tested.** Playwright's WebKit build shares Safari's engine but is not
  Safari (different storage policies, no iOS). Treat Safari and iOS as untested.
- Requires a current evergreen browser (ES2022, IndexedDB, `createImageBitmap`, CSS `color-mix`,
  `dvh`, `overflow: clip`).
- Safari/WebKit do not focus buttons on click, so after closing the photo viewer with the mouse,
  focus returns to the page rather than the print (keyboard use is unaffected).
- Safari deletes site data for sites not visited for 7 days unless the site is added to the Home
  Screen (Apple's storage policy). Make backups.
- Private/incognito windows keep nothing after they close.

## Known limitations

- The PIN is an app lock, not encryption (see *About the PIN*); backups are not encrypted either.
- Data lives in one browser profile at one address; there is no sync. Move it with a backup file.
- Phones in landscape show the full spread at a small size; hold the phone upright to write.
- Search scans entries in memory: fast for many thousands of entries, not designed for millions.

## Roadmap

| Milestone | Scope |
| --- | --- |
| **M1 — Foundation** ✅ | Tooling, folder structure, design tokens, typography architecture, Dexie database and repositories, tests, docs. |
| **M2 — The Diary Object** ✅ | Wooden desk scene, closed leather diary, clasp, cover-opening animation, parchment page spread, bookmark ribbon. |
| **M3 — Writing & Diary Management** ✅ | Writing on the page with autosave, a mood and an ink per day, date-based page turning, the almanac date picker, a persisted bookmark. |
| **M4 — Memories, Atmosphere & Personalization** ✅ | Photographs, special memories, search, time-of-day atmosphere, synthesised book sounds and ambience, preferences, optional PIN lock. |
| **M5 — Backup & Polish** ✅ | Backup files with checksums, reviewed merge/replace restore, reminders, storage status, cross-browser fixes, accessibility and small-screen polish, large-diary testing. |

## Testing

M5 adds suites for the backup format, export (photos included, PIN excluded), validation of damaged
and hostile files, merge and replace restores, conflict choices, transactional rollback, reminders
and the other-tab guard. `npm test` runs every suite (177 tests) against `fake-indexeddb`. Browser
behaviour (layout, focus, axe, real IndexedDB) is checked separately in real browsers, as above.

M4 adds suites for photographs (adding, several at once, reloading, removing one, never deleting
the entry, unsupported and oversized files, dates), special memories, search (exact, partial, case,
phrases, several matches, empty queries, after edits), the time-of-day periods and clock, the audio
engine (with a fake `AudioContext`: autoplay, toggles, volumes, no overlapping voices, cleanup), and
the PIN lock (hashing, verification, changing, removing, throttling across reopening, diary data
untouched), plus the v1 → v3 migration.

`npm test` runs the book state machine, date-based page turning, calendar and formatting tests,
the autosave scheduler (debounce, ordering, failure and retry), and the database suites against
`fake-indexeddb`, a spec-compliant IndexedDB for Node. M3 added `syncEntry`, spread loading, the
almanac query, the v1 → v2 migration, bookmark persistence, and autosave wired to the real
repository: rapid typing, switching dates with a save pending, editing existing entries, failure
and retry, and restoring after reopening. It covers create, read by date, the duplicate-date rejection (in both the repository and
the raw IndexedDB constraint), update, upsert, delete, range queries, validation, settings
persistence, and reopening the database. Persistence across a real browser restart was also
checked manually in headless Chrome during M1.
