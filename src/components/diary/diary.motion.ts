/**
 * Shared timings and easings for the diary's physical motion.
 * Keep these in step with the duration tokens in src/styles/animations.css.
 */

type CubicBezier = [number, number, number, number];

export const EASE = {
  /** A heavy board leaving rest: slow start, long deceleration. */
  lift: [0.5, 0.02, 0.18, 1] as CubicBezier,
  /** Metal being pushed/turned: quick, firm. */
  mechanism: [0.3, 0, 0.2, 1] as CubicBezier,
  /** A paper leaf: picks up quickly, floats down. */
  leaf: [0.42, 0.06, 0.22, 1] as CubicBezier,
  /** Setting something back down. */
  settle: [0.55, 0, 0.3, 1] as CubicBezier,
} as const;

/** Seconds. */
export const TIMING = {
  claspPress: 0.28,
  knobTurn: 0.45,
  strapSwing: 0.95,
  coverOpen: 1.9,
  coverClose: 1.45,
  strapReturn: 0.8,
  knobReturn: 0.35,
  pageTurn: 1.0,
} as const;

/** Resting angles (degrees, rotateY). */
export const ANGLE = {
  coverOpen: -180,
  /** Released strap lies on the desk, just propped by its metal end. */
  strapReleased: 174,
  knobUnlocked: 90,
} as const;
