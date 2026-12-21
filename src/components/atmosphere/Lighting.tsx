import { memo, type CSSProperties } from 'react';

/** Fixed, hand-placed motes so the scene is identical on every load (no random layout shift). */
const MOTES: ReadonlyArray<{ x: number; y: number; size: number; duration: number; delay: number; dx: number; opacity: number }> = [
  { x: 14, y: 28, size: 2, duration: 14, delay: 0, dx: 26, opacity: 0.55 },
  { x: 21, y: 62, size: 3, duration: 18, delay: 4, dx: -18, opacity: 0.45 },
  { x: 9, y: 80, size: 2, duration: 16, delay: 9, dx: 30, opacity: 0.4 },
  { x: 33, y: 16, size: 2, duration: 20, delay: 6, dx: 12, opacity: 0.5 },
  { x: 78, y: 22, size: 2, duration: 17, delay: 2, dx: -24, opacity: 0.35 },
  { x: 88, y: 58, size: 3, duration: 21, delay: 11, dx: -14, opacity: 0.35 },
  { x: 70, y: 84, size: 2, duration: 15, delay: 7, dx: 20, opacity: 0.3 },
  { x: 47, y: 8, size: 2, duration: 19, delay: 13, dx: -10, opacity: 0.4 },
];

/**
 * The room's light laid over the scene: a wash of window light by day, amber warmth in the
 * evening, the dark of night drawing in around the desk, the vignette, and a few drifting motes
 * of dust. The centre of every layer stays clear, so the pages read the same at any hour.
 * Each layer's opacity is set per time of day in atmosphere.css.
 */
export const Lighting = memo(function Lighting() {
  return (
    <>
      <div className="atmo-daywash" aria-hidden />
      <div className="atmo-warmth" aria-hidden />
      <div className="atmo-night" aria-hidden />
      <div className="lighting-vignette" aria-hidden />
      <div className="lighting-motes" aria-hidden>
        {MOTES.map((m, i) => (
          <span
            key={i}
            className="mote"
            style={
              {
                left: `${m.x}%`,
                top: `${m.y}%`,
                width: m.size,
                height: m.size,
                animationDuration: `${m.duration}s`,
                animationDelay: `${m.delay}s`,
                '--mote-dx': `${m.dx}px`,
                '--mote-opacity': m.opacity,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </>
  );
});
