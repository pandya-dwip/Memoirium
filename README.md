# MEMOIRIUM

*An ancient, leather-bound diary that lives only on your device.*

MEMOIRIUM is a personal digital diary designed to feel like writing in a magical antique book:
a diary resting on a wooden desk, a brass clasp, a cover that swings open, parchment pages,
handwritten ink, a silk bookmark ribbon and the quiet sounds of a candlelit room.
You write one page per day for your thoughts, feelings and memories, and mark special memories to return to.

> **Private by design.** MEMOIRIUM has **no backend, no accounts and no cloud sync**.
> Every entry and setting is stored in your browser's IndexedDB on your own device, and nothing
> is sent over the network. Your data leaves the device only when you export a backup yourself (M5).

**Current status:** M2 — The Physical Diary (complete). The diary sits on its desk, unlocks, opens
and turns its pages. The pages hold sample content until writing arrives in M3.

## Using the diary

| Do this | What happens |
| --- | --- |
| Click the brass clasp (or focus it and press Enter) | The boss turns, the strap swings off over the fore-edge, and the cover opens around the spine. |
| Click a page's dog-eared bottom corner, or press **→** / **←** | A leaf turns to the next or previous spread. |
| Click the ribbon | The ribbon marks the open spread. It tucks between the leaves when you turn away. |
| Click the strap lying on the desk, or press **Esc** | The diary closes and the clasp fastens. |

Clicks and keys pressed while something is moving are ignored. With the system's "reduce
motion" setting on, every movement completes instantly.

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

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server with hot reload. |
| `npm run build` | Type-check, then build the production bundle into `dist/`. |
| `npm run preview` | Serve the built `dist/` locally to check the production build. |
| `npm run lint` | Run ESLint over the project. |
| `npm run typecheck` | Run the TypeScript compiler without emitting files. |
| `npm test` | Run the Vitest suite (database, book state machine, page turning, utilities). |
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
│   │   ├── sounds/{sfx,ambient}/
│   │   └── decorations/     clasp, ribbon, corners, magical effects
│   └── favicon/
├── assets-src/textures/     Procedural SVG sources for the textures (`npm run textures`)
├── scripts/                 build-textures.mjs
├── src/
│   ├── app/                 App shell: App.tsx, AppProviders.tsx, app.config.ts (static config + default settings)
│   ├── components/
│   │   ├── diary/           The book: cover, clasp, pages, ribbon, page flip, ornaments
│   │   ├── editor/          Writing surface, mood and ink selectors                 (M3)
│   │   ├── navigation/      Date picker, previous/next day                          (M3)
│   │   ├── atmosphere/      Desk and lighting; audio controls arrive in M4
│   │   └── common/          Shared pieces (ErrorBoundary, …)
│   ├── hooks/               Bridges between UI and services (see hooks/README.md)
│   ├── services/
│   │   ├── database/        Dexie database, repositories, errors, startup
│   │   ├── assets/          Asset manifest and URL helper
│   │   ├── backup/          Export / import                                         (M5)
│   │   └── audio/           Sound playback                                          (M4)
│   ├── store/               React-context providers for app state                   (M3)
│   ├── types/               Domain types: diary, mood, settings
│   ├── utils/               Pure helpers: dates, validation, formatting
│   ├── styles/              globals.css (tokens) · typography.css · atmosphere.css · diary.css · animations.css
│   └── main.tsx
├── tests/                   Vitest suites (run against a spec-compliant in-memory IndexedDB)
├── index.html · vite.config.ts · tsconfig.json · eslint.config.js
```

Folders for later milestones contain a short `README.md` listing the files they will hold, so
there are no empty placeholder source files.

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
  `bronze` (muted bronze), `ink-*` (iron-gall, sepia, midnight-blue, oxblood, forest),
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

## Database architecture

One IndexedDB database, **`memoirium`**, managed by Dexie (`src/services/database/db.ts`).

| Table | Primary key | Indexes | Purpose |
| --- | --- | --- | --- |
| `entries` | `id` (UUID) | **`&date` (unique)**, `mood`, `updatedAt` | One diary entry per calendar day |
| `settings` | `key` | — | Key/value preferences, one row per setting |

### Diary entries

```ts
interface DiaryEntry {
  id: string;              // UUID
  date: string;            // 'YYYY-MM-DD' (local calendar day), UNIQUE
  content: string;
  mood: Mood | null;       // 'joyful' | 'calm' | 'reflective' | …
  inkColor: InkColor;      // 'iron-gall' | 'sepia' | 'midnight-blue' | 'oxblood' | 'forest'
  photos: string[];
  isSpecialMemory: boolean;
  createdAt: string;       // ISO-8601
  updatedAt: string;       // ISO-8601
}
```

**One entry per date** is enforced twice. The unique `&date` index makes IndexedDB itself reject
a second row for the same day, and the repository converts that into a `DuplicateEntryError`.
`saveEntry()` performs get-or-create inside a single transaction. Autosave uses it, so it can never
create a duplicate.

`isSpecialMemory` is not indexed because IndexedDB cannot index boolean values. Filtering
special memories is done in memory, which is fast at diary scale.

Repository API (`diary.repository.ts`): `getEntryByDate`, `createEntry`, `updateEntry`,
`saveEntry` (upsert), `deleteEntry`, `listEntriesInRange`, `listEntryDates`, `listAllEntries`,
`countEntries`. All inputs are validated (`utils/validation.utils.ts`). Invalid dates such as
`2025-02-30` and unknown moods or inks raise a `ValidationError`.

### Settings

```ts
interface AppSettings {
  lastVisitedDate: string | null;   // where the bookmark ribbon sits
  soundEffectsEnabled: boolean;
  ambientAudioEnabled: boolean;
  volume: number;                   // 0–1
  selectedInkColor: InkColor;
  lock: { enabled; passphraseHash; salt; hint };   // only a salted hash is ever stored
  reducedMotion: boolean;
}
```

Settings are stored one row per key, and missing keys fall back to `DEFAULT_SETTINGS`
(`app/app.config.ts`). Adding a preference later needs no migration. API (`settings.repository.ts`):
`getSetting`, `setSetting`, `getAllSettings`, `updateSettings`, `resetSettings`.

### Schema changes

Add a new `this.version(n).stores({...})` block (with an `.upgrade()` if data must move). Never
edit an existing version.

## Local storage: what this means for you

- Data is stored **per browser and per site origin**. Opening the app in another browser, another
  profile, or from a different URL/port shows a separate, empty diary.
- Clearing the browser's site data for MEMOIRIUM **deletes your diary**. Private/incognito windows
  discard everything when closed.
- Browsers may evict storage under severe disk pressure. A later milestone will request
  persistent storage (`navigator.storage.persist()`) and add export/import backups (M5).

## Roadmap

| Milestone | Scope |
| --- | --- |
| **M1 — Foundation** ✅ | Tooling, folder structure, design tokens, typography architecture, Dexie database and repositories, tests, docs. |
| **M2 — The Diary Object** ✅ | Wooden desk scene, closed leather diary, clasp, cover-opening animation, parchment page spread, bookmark ribbon. |
| **M3 — Writing & Navigation** | Handwritten editor with autosave, mood and ink selectors, page-flip between days, date picker, special memories. |
| **M4 — Atmosphere & Sound** | Candlelight and magical effects, book/clasp/page/pen sound effects, ambient audio and controls. |
| **M5 — Memories, Backup & Polish** | Photos, export/import backups, optional app lock, persistent storage, accessibility and performance polish. |

## Testing

`npm test` runs the book state machine, page-turn and formatting tests, and the database suite
against `fake-indexeddb`, a spec-compliant IndexedDB for Node. It covers create, read by date, the duplicate-date rejection (in both the repository and
the raw IndexedDB constraint), update, upsert, delete, range queries, validation, settings
persistence, and reopening the database. Persistence across a real browser restart was also
checked manually in headless Chrome during M1.
