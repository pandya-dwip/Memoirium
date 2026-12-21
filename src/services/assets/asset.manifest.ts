/**
 * Asset-loading conventions for MEMOIRIUM.
 *
 * - All binary assets live under /public/assets and are served as-is (no bundler hashing),
 *   so large textures and audio never bloat the JS bundle.
 * - Components never hard-code asset paths: they reference an entry in ASSETS.
 * - File naming: kebab-case, `<subject>-<variant>.<ext>`, e.g. `walnut-desk-01.webp`.
 * - Preferred formats: textures → .webp, rendered from the procedural SVG sources in assets-src/
 *   (`npm run textures`); never use filter-heavy SVG directly as a CSS background,
 *   audio → .ogg plus .mp3 (Safari), fonts → .woff2.
 * - Metalwork and ornaments (clasp, corners, medallion, ribbon) are inline SVG/CSS components in
 *   src/components/diary, not files: they stay crisp at any size and share the design tokens.
 * - Sound entries are listed now so their paths are agreed; the files arrive in M4.
 *   Use `assetUrl()` so paths keep working if the app is later served from a sub-path.
 */

export function assetUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}/assets/${relativePath.replace(/^\//, '')}`;
}

/** An audio asset with format alternatives, best first. */
export interface AudioAsset {
  sources: readonly string[];
  loop: boolean;
}

const audio = (name: string, folder: 'sfx' | 'ambient', loop = false): AudioAsset => ({
  sources: [assetUrl(`sounds/${folder}/${name}.ogg`), assetUrl(`sounds/${folder}/${name}.mp3`)],
  loop,
});

export const ASSETS = {
  textures: {
    deskWood: assetUrl('textures/wood/desk-wood.webp'),
    coverLeather: assetUrl('textures/leather/cover-leather.webp'),
    pageParchment: assetUrl('textures/parchment/page-parchment.webp'),
  },
  sounds: {
    bookOpen: audio('book-open', 'sfx'),
    claspUnlock: audio('clasp-unlock', 'sfx'),
    pageTurn: audio('page-turn', 'sfx'),
    penWriting: audio('pen-writing', 'sfx'),
    ambientRoom: audio('ambient-room', 'ambient', true),
  },
} as const;

export type SoundName = keyof typeof ASSETS.sounds;
