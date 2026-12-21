import { useId, type SVGProps } from 'react';

/**
 * Hand-drawn SVG ornaments for the diary. Original artwork for MEMOIRIUM.
 * Line ornaments use `currentColor` so the same piece can be gilt on leather or inked on paper.
 * Metal pieces carry their own gradients; ids come from useId so instances never collide.
 */

type OrnamentProps = SVGProps<SVGSVGElement>;

/** Horizontal divider: a lozenge between two hairlines ending in scrolls. */
export function Flourish({ bare = false, ...props }: OrnamentProps & { bare?: boolean }) {
  return (
    <svg viewBox="0 0 200 20" fill="none" stroke="currentColor" aria-hidden {...props}>
      <path d="M88 10H24M112 10h64" strokeWidth="0.9" />
      <path d="M24 10c-6 0-9-5-5-7.2 3.4-1.8 6 2.6 2.6 4" strokeWidth="0.9" />
      <path d="M176 10c6 0 9-5 5-7.2-3.4-1.8-6 2.6-2.6 4" strokeWidth="0.9" />
      {!bare && <path d="M100 3.5 106.5 10 100 16.5 93.5 10Z" fill="currentColor" stroke="none" />}
      {!bare && <path d="M100 6.5 103.5 10 100 13.5 96.5 10Z" fill="none" strokeWidth="0.6" opacity="0.6" />}
      <circle cx="85" cy="10" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="115" cy="10" r="1.6" fill="currentColor" stroke="none" />
      <path d="M60 10c4-3.5 9-3.5 12 0M140 10c-4-3.5-9-3.5-12 0" strokeWidth="0.7" opacity="0.7" />
    </svg>
  );
}

/** Small leaf ornament (hedera) for page footers. */
export function Fleuron(props: OrnamentProps) {
  return (
    <svg viewBox="0 0 24 16" fill="currentColor" aria-hidden {...props}>
      <path d="M2 8c4-6 11-7 15-3 1.6 1.6 1.6 4.6 0 6-4 4-11 3-15-3Zm15 0c2 0 3.6-.8 5-2-1 2-1 2 0 4-1.4-1.2-3-2-5-2Z" />
    </svg>
  );
}

/** Filigree corner for a tooled frame (drawn top-left; rotate for other corners). */
export function GiltCorner(props: OrnamentProps) {
  return (
    <svg viewBox="0 0 60 60" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden {...props}>
      <path d="M12 44C12 26 26 12 44 12" strokeWidth="1.2" />
      <path d="M15 15c8 0 12 6 8 10-3 3-7 0-5-3" strokeWidth="1.2" />
      <path d="M44 12c4-3.5 10-2.5 11 1.5M12 44c-3.5 4-2.5 10 1.5 11" strokeWidth="1" />
      <path d="M26 20c3-1.6 6-1.4 8 .4M20 26c-1.6 3-1.4 6 .4 8" strokeWidth="0.8" opacity="0.8" />
      <circle cx="8" cy="8" r="2.4" fill="currentColor" stroke="none" />
      <circle cx="30" cy="30" r="1.3" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Central cover emblem: a crescent moon and star within a ring of rays. */
export function Medallion(props: OrnamentProps) {
  const rays = Array.from({ length: 32 }, (_, i) => (i * 360) / 32);
  const dots = Array.from({ length: 12 }, (_, i) => (i * 360) / 12 + 15);
  return (
    <svg viewBox="0 0 120 120" fill="none" stroke="currentColor" aria-hidden {...props}>
      <circle cx="60" cy="60" r="56" strokeWidth="1.4" />
      <circle cx="60" cy="60" r="52.5" strokeWidth="0.6" />
      <circle cx="60" cy="60" r="35" strokeWidth="0.9" />
      {rays.map((deg) => (
        <line
          key={deg}
          x1="60"
          y1={60 - 38}
          x2="60"
          y2={60 - (deg % 22.5 === 0 ? 49 : 44)}
          strokeWidth={deg % 22.5 === 0 ? 1.2 : 0.7}
          transform={`rotate(${deg} 60 60)`}
        />
      ))}
      {dots.map((deg) => (
        <circle key={deg} cx="60" cy="9.5" r="1.1" fill="currentColor" stroke="none" transform={`rotate(${deg} 60 60)`} />
      ))}
      <path d="M66 36a24 24 0 1 0 0 48 30 30 0 0 1 0-48Z" fill="currentColor" stroke="none" />
      <path d="M72 46l2.2 6.3 6.3 2.2-6.3 2.2L72 63l-2.2-6.3-6.3-2.2 6.3-2.2Z" fill="currentColor" stroke="none" />
      <circle cx="80" cy="68" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="76" cy="40" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Shared antique-brass gradient definitions. */
function BrassDefs({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}-brass`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#f1dca0" />
        <stop offset="0.3" stopColor="#c9a256" />
        <stop offset="0.55" stopColor="#8a6427" />
        <stop offset="0.78" stopColor="#d2ae62" />
        <stop offset="1" stopColor="#5e4019" />
      </linearGradient>
      <radialGradient id={`${id}-rivet`} cx="0.35" cy="0.3" r="0.75">
        <stop offset="0" stopColor="#fff1c9" />
        <stop offset="0.35" stopColor="#d4b06a" />
        <stop offset="1" stopColor="#4a3112" />
      </radialGradient>
    </defs>
  );
}

/** Brass corner protector (drawn top-left; rotate for other corners). */
export function MetalCorner(props: OrnamentProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 50 50" aria-hidden {...props}>
      <BrassDefs id={id} />
      <path d="M0 0h48c-6 4-15 6-22 10C17 15 13 22 10 30 8 37 5 43 0 48Z" fill={`url(#${id}-brass)`} />
      <path
        d="M4 4h30c-6 3-12 5-16 8.5S11 21 8 28c-1.4 3.4-2.6 6.4-4 8.6Z"
        fill="none"
        stroke="#4a3112"
        strokeWidth="0.8"
        opacity="0.75"
      />
      <path d="M8 8c5 0 9 2 11 5M8 8c0 5 2 9 5 11" fill="none" stroke="#3a250c" strokeWidth="0.7" opacity="0.6" />
      <circle cx="9" cy="9" r="2.6" fill={`url(#${id}-rivet)`} />
      <circle cx="27" cy="6" r="1.5" fill={`url(#${id}-rivet)`} />
      <circle cx="6" cy="27" r="1.5" fill={`url(#${id}-rivet)`} />
    </svg>
  );
}

/** The engraved plate at the free end of the clasp strap (tip points left). */
export function ClaspPlate(props: OrnamentProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 52" aria-hidden {...props}>
      <BrassDefs id={id} />
      <path d="M62 5H24C15 5 8 14 2 26c6 12 13 21 22 21h38Z" fill={`url(#${id}-brass)`} stroke="#3e2a0f" strokeWidth="0.8" />
      <path d="M58 9H25c-7 0-12 7-17.5 17C13 36 18 43 25 43h33Z" fill="none" stroke="#4a3112" strokeWidth="0.8" opacity="0.8" />
      <path
        d="M16 26c3-6 7-9 10-7 2.4 1.6.6 5-1.6 3.4M16 26c3 6 7 9 10 7 2.4-1.6.6-5-1.6-3.4"
        fill="none"
        stroke="#3a250c"
        strokeWidth="0.9"
        opacity="0.7"
      />
      <path d="M48 14c3 2 4.6 6.4 4.6 12S51 36 48 38" fill="none" stroke="#3a250c" strokeWidth="0.8" opacity="0.55" />
      <circle cx="56" cy="12" r="2" fill={`url(#${id}-rivet)`} />
      <circle cx="56" cy="40" r="2" fill={`url(#${id}-rivet)`} />
    </svg>
  );
}

/** The turning boss on the clasp plate. Its slot shows whether the clasp is locked. */
export function ClaspBoss(props: OrnamentProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 30 30" aria-hidden {...props}>
      <BrassDefs id={id} />
      <circle cx="15" cy="15" r="13.5" fill={`url(#${id}-brass)`} stroke="#3e2a0f" strokeWidth="0.8" />
      <circle cx="15" cy="15" r="10" fill={`url(#${id}-rivet)`} stroke="#5e4019" strokeWidth="0.6" />
      {Array.from({ length: 12 }, (_, i) => (
        <line key={i} x1="15" y1="2.4" x2="15" y2="4.2" stroke="#3a250c" strokeWidth="0.7" transform={`rotate(${i * 30} 15 15)`} />
      ))}
      <rect x="13.6" y="6.5" width="2.8" height="17" rx="1.2" fill="#2a1a08" opacity="0.85" />
      <rect x="14.1" y="7" width="0.8" height="16" rx="0.4" fill="#fff1c9" opacity="0.25" />
    </svg>
  );
}

/** The keeper fixed to the front cover that the clasp latches into. */
export function ClaspKeeper(props: OrnamentProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 40 52" aria-hidden {...props}>
      <BrassDefs id={id} />
      <rect x="2" y="2" width="36" height="48" rx="5" fill={`url(#${id}-brass)`} stroke="#3e2a0f" strokeWidth="0.8" />
      <rect x="6" y="6" width="28" height="40" rx="3" fill="none" stroke="#4a3112" strokeWidth="0.7" opacity="0.7" />
      <rect x="15" y="14" width="10" height="24" rx="2.5" fill="#1f1206" />
      <rect x="16" y="15" width="8" height="2" rx="1" fill="#000" opacity="0.4" />
      {[
        [9, 9],
        [31, 9],
        [9, 43],
        [31, 43],
      ].map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.8" fill={`url(#${id}-rivet)`} />
      ))}
    </svg>
  );
}

/** An eight-pointed star, as stamped in gold leaf: the mark of a special memory. */
export function GiltStar(props: OrnamentProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden {...props}>
      <path
        d="M12 1.5 13.6 8 19.4 4.6 16 10.4 22.5 12 16 13.6 19.4 19.4 13.6 16 12 22.5 10.4 16 4.6 19.4 8 13.6 1.5 12 8 10.4 4.6 4.6 10.4 8Z"
        fill="var(--star-fill, currentColor)"
        stroke="var(--star-stroke, none)"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2.2" fill="var(--star-eye, none)" />
    </svg>
  );
}
