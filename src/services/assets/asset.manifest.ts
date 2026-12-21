/**
 * Asset-loading conventions for MEMOIRIUM.
 *
 * - All binary assets live under /public/assets and are served as-is (no bundler hashing),
 *   so large textures and audio never bloat the JS bundle.
 * - Components never hard-code asset paths: they reference an entry in ASSETS.
 * - File naming: kebab-case, `<subject>-<variant>.<ext>`, e.g. `walnut-desk-01.webp`.
 * - Preferred formats: textures → .webp, rendered from the procedural SVG sources in assets-src/
 *   (`npm run textures`); never use filter-heavy SVG directly as a CSS background,
 *   fonts → .woff2.
 * - Metalwork and ornaments (clasp, corners, medallion, ribbon) are inline SVG/CSS components in
 *   src/components/diary, not files: they stay crisp at any size and share the design tokens.
 * - Sounds are not files: they are synthesised on the device (services/audio/audio.service.ts).
 * - Use `assetUrl()` so paths keep working if the app is later served from a sub-path.
 */

export function assetUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}/assets/${relativePath.replace(/^\//, '')}`;
}

export const ASSETS = {
  textures: {
    deskWood: assetUrl('textures/wood/desk-wood.webp'),
    coverLeather: assetUrl('textures/leather/cover-leather.webp'),
    pageParchment: assetUrl('textures/parchment/page-parchment.webp'),
  },
} as const;

