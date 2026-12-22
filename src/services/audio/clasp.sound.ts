/**
 * The brass clasp being undone, rendered sample by sample into a buffer.
 *
 * Layers, each placed on the clasp's animation (times in seconds from the click; derived from
 * TIMING and EASE in components/diary/diary.motion.ts, checked by tests/audio.test.ts):
 *
 *   0.10        the plate seats against the keeper as it is pressed: a muffled touch
 *   0.07–0.237  the boss turns: a gritty cam scrape (friction noise with stick-slip grain)
 *   0.237       the latch lets go: a bright sear tick, then 16 ms later the fuller clack of the
 *               plate and its short ring, with a little weight from the board beneath
 *   0.329       the boss swings to its stop: a soft knock
 *   0.55–0.72   the plate slides off the keeper: metal on metal, ending as it clears the edge
 *   0.62–1.20   the strap bends over the fore-edge: a soft leather creak whose grain follows the
 *               strap's speed
 *   1.25–1.50   the strap's brass end comes down on the desk: a touch and three smaller bounces,
 *               with a faint jingle of the loose parts, fading before the cover's creak builds
 *
 * Brass is modal (damped, inharmonic partials struck by a tiny noise impulse), never a plain
 * tone; friction and leather are filtered noise and impulse trains through resonators. A few
 * faint, low-passed reflections place it on a desk in a room. Slightly right of centre, where the
 * clasp is.
 */

/** Seconds from the click. See the header; keep in step with the clasp animation. */
export const CLASP_UNLOCK_TIMES = {
  press: 0.1,
  turnStart: 0.07,
  release: 0.237,
  stop: 0.329,
  strapStart: 0.51,
  strapDuration: 0.95,
  landing: 1.25,
} as const;

/** The lift easing of the strap (EASE.lift): its speed shapes the leather. */
const STRAP_EASE = [0.5, 0.02, 0.18, 1] as const;

type Rng = () => number;
type Mode = readonly [freq: number, amp: number, decay: number];

export interface ClaspRender {
  left: Float32Array;
  right: Float32Array;
}

/**
 * Renders the clasp unlocking. `brief` (reduced motion: nothing visibly moves) keeps only the
 * latch itself and its ring, starting at once. `rng` makes each variant slightly different.
 */
export function renderClaspUnlock(rate: number, rng: Rng, brief = false): ClaspRender {
  const T = CLASP_UNLOCK_TIMES;
  const shift = brief ? T.release - 0.01 : 0;
  const seconds = brief ? 0.5 : T.landing + 0.42;
  const n = Math.floor(rate * seconds);
  // Mechanism (right of centre) and strap/desk (further right) are rendered separately, then panned.
  const mech = new Float32Array(n);
  const strap = new Float32Array(n);
  const nyquist = rate * 0.45;
  const at = (s: number) => Math.floor((s - shift) * rate);
  const jitter = (x: number, amount: number) => x * (1 + (rng() * 2 - 1) * amount);

  /** A struck metal part: inharmonic partials with their own decays, after a 0.3 ms onset. */
  const strike = (out: Float32Array, time: number, gain: number, modes: readonly Mode[], detune = 0.01) => {
    const start = at(time);
    const onset = Math.max(1, Math.floor(rate * 0.0003));
    for (const [f0, amp, decay] of modes) {
      const f = jitter(f0, detune);
      if (f > nyquist) continue;
      const w = (2 * Math.PI * f) / rate;
      const k = Math.exp(-1 / (decay * rate));
      const len = Math.min(n - start, Math.floor(decay * rate * 7));
      let env = amp * gain;
      const phase = rng() * Math.PI * 2;
      for (let i = 0; i < len; i++) {
        const o = start + i;
        if (o >= 0) out[o] = (out[o] ?? 0) + env * Math.sin(w * i + phase) * (i < onset ? i / onset : 1);
        env *= k;
      }
    }
  };

  /** A tiny impulse of noise, the contact itself before the part rings. `brightness` 0–1: muffled to crisp. */
  const tick = (out: Float32Array, time: number, gain: number, ms: number, brightness: number) => {
    const start = at(time);
    const len = Math.floor((rate * ms) / 1000);
    let lp = 0;
    for (let i = 0; i < len && start + i < n; i++) {
      lp += (rng() * 2 - 1 - lp) * brightness;
      const o = start + i;
      if (o >= 0) out[o] = (out[o] ?? 0) + lp * gain * Math.exp((-5 * i) / len);
    }
  };

  /**
   * Friction: noise through a band-pass whose centre moves, multiplied by stick-slip grains.
   * `shape(p)` is the level over the span (0–1 → 0–1), `centre(p)` the band's centre in Hz.
   */
  const friction = (out: Float32Array, from: number, to: number, gain: number, q: number, grainsPerSecond: number, centre: (p: number) => number, shape: (p: number) => number) => {
    const start = Math.max(0, at(from));
    const end = Math.min(n, at(to));
    let low = 0;
    let band = 0;
    let grain = 0;
    let next = start;
    for (let o = start; o < end; o++) {
      const p = (o - start) / Math.max(1, end - start);
      if (o >= next) {
        grain = 0.35 + rng() * 0.65;
        next = o + Math.floor((rate / grainsPerSecond) * (0.4 + rng() * 1.2));
      }
      grain *= 0.9965;
      // Chamberlin state-variable filter, retuned each sample (stable below rate/6).
      const f = 2 * Math.sin((Math.PI * Math.min(centre(p), rate / 6.5)) / rate);
      const high = rng() * 2 - 1 - low - band / q;
      band += f * high;
      low += f * band;
      out[o] = (out[o] ?? 0) + band * gain * shape(p) * (0.25 + grain);
    }
  };

  /** Leather: a train of stick-slip impulses through the strap's resonances. */
  const leather = (out: Float32Array, from: number, to: number, gain: number) => {
    const start = Math.max(0, at(from));
    const end = Math.min(n, at(to));
    // [Hz, Q, weight]: leather's body lives low; the top resonance only adds its dry edge.
    const formants = [
      [540, 7, 1.8],
      [1180, 6, 1],
      [2350, 4.5, 0.45],
    ].map(([freq, q, weight]) => ({ f: 2 * Math.sin((Math.PI * jitter(freq ?? 0, 0.03)) / rate), q: q ?? 1, weight: weight ?? 1, low: 0, band: 0 }));
    let next = start;
    let wobble = 0;
    let wobbleTarget = 1;
    // Each stick-slip grain is a burst of 2–4 ms of noise, which rings the strap's resonances.
    let grainLeft = 0;
    let grainLength = 1;
    let grainLevel = 0;
    for (let o = start; o < end; o++) {
      const time = o / rate + shift;
      const speed = strapSpeed((time - T.strapStart) / T.strapDuration);
      if (o >= next) {
        // Grains come faster as the strap moves faster: 14 to ~80 a second, never regular.
        const perSecond = 14 + 70 * speed;
        next = o + Math.floor((rate / perSecond) * (0.55 + rng() * 0.9));
        grainLength = Math.floor(rate * (0.002 + rng() * 0.002));
        grainLeft = grainLength;
        grainLevel = (0.5 + rng() * 0.5) * Math.pow(speed, 0.45);
        if (rng() < 0.08) wobbleTarget = 0.45 + rng() * 0.55; // the creak comes and goes
      }
      let input = 0;
      if (grainLeft > 0) {
        input = (rng() * 2 - 1) * grainLevel * (grainLeft / grainLength);
        grainLeft--;
      }
      wobble += (wobbleTarget - wobble) * 0.0008;
      let sum = 0;
      for (const r of formants) {
        const high = input - r.low - r.band / r.q;
        r.band += r.f * high;
        r.low += r.f * r.band;
        sum += r.band * r.weight;
      }
      const edge = Math.min(1, (o - start) / (rate * 0.04), (end - o) / (rate * 0.08));
      out[o] = (out[o] ?? 0) + sum * gain * wobble * edge;
    }
  };

  // ── The latch ──
  const PLATE: Mode[] = [
    [1480, 1, 0.07],
    [2630, 0.7, 0.05],
    [2641, 0.35, 0.12], // a near twin: the slow shimmer of a real casting
    [3910, 0.5, 0.032],
    [5470, 0.32, 0.02],
    [7160, 0.18, 0.012],
  ];
  const SEAR: Mode[] = [
    [3150, 1, 0.022],
    [4720, 0.7, 0.016],
    [6380, 0.45, 0.011],
    [8940, 0.25, 0.007],
  ];
  const BOARD: Mode[] = [
    [205, 1, 0.026],
    [380, 0.55, 0.018],
  ];
  const release = T.release;
  tick(mech, release, 0.22, 0.5, 0.75);
  strike(mech, release, 0.06, SEAR);
  tick(mech, release + 0.016, 0.3, 0.8, 0.6);
  strike(mech, release + 0.016, 0.11, PLATE);
  strike(mech, release + 0.016, 0.13, BOARD, 0.03);
  strike(mech, T.stop, 0.018, [
    [2210, 1, 0.014],
    [3480, 0.6, 0.01],
    [300, 0.8, 0.012],
  ]);

  if (!brief) {
    // ── Before the release: pressing, then the cam turning ──
    tick(mech, T.press, 0.25, 2.5, 0.04);
    strike(mech, T.press, 0.03, BOARD, 0.05);
    friction(
      mech,
      T.turnStart,
      release + 0.004,
      0.055,
      2,
      110,
      (p) => 1700 + 1100 * p,
      (p) => Math.min(1, p / 0.18) * (0.55 + 0.45 * p),
    );

    // ── The plate sliding off the keeper ──
    const slideFrom = T.strapStart + 0.04;
    const slideTo = T.strapStart + 0.21;
    friction(
      mech,
      slideFrom,
      slideTo,
      0.03,
      1.6,
      380,
      (p) => 2500 + 1100 * p,
      (p) => Math.sin(Math.PI * Math.min(1, p * 1.15)) ** 1.5,
    );
    strike(mech, slideTo, 0.012, [
      [4130, 1, 0.006],
      [6290, 0.6, 0.004],
    ]);

    // ── The strap bending over the fore-edge ──
    leather(strap, T.strapStart + 0.11, T.strapStart + 0.72, 0.1);
    friction(
      strap,
      T.strapStart + 0.1,
      T.strapStart + 0.65,
      0.006,
      0.8,
      900,
      () => 1800,
      (p) => strapSpeed(0.1 + p * 0.6),
    );

    // ── The brass end on the desk: a touch, three smaller bounces, loose parts jingling ──
    const END: Mode[] = [
      [1720, 1, 0.09],
      [2890, 0.6, 0.06],
      [4330, 0.42, 0.04],
      [6050, 0.25, 0.025],
    ];
    const DESK: Mode[] = [
      [165, 1, 0.025],
      [430, 0.45, 0.012],
    ];
    const bounces = [0, 0.045, 0.073, 0.09];
    const levels = [0.75, 0.32, 0.15, 0.07];
    bounces.forEach((offset, i) => {
      const hit = T.landing + offset + (i ? (rng() - 0.5) * 0.004 : 0);
      const level = levels[i] ?? 0;
      tick(strap, hit, 0.1 * level, 0.6, 0.5);
      strike(strap, hit, 0.045 * level, END, 0.012);
      strike(strap, hit, 0.06 * level, DESK, 0.03);
      // A loose rivet or two answering a moment later.
      for (let j = 0; j < 2; j++) {
        strike(strap, hit + 0.006 + rng() * 0.012, 0.01 * level, [
          [jitter(5250, 0.05), 1, 0.004],
          [jitter(7400, 0.05), 0.6, 0.003],
        ]);
      }
    });
  }

  // ── Pan, then a few faint, darkened reflections from the desk and the room ──
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const m = mech[i] ?? 0;
    const s = strap[i] ?? 0;
    left[i] = m * 0.84 + s * 0.72;
    right[i] = m + s;
  }
  const dryLeft = left.slice();
  const dryRight = right.slice();
  // [delay s, level, from, to]: alternating sides, each darker (one-pole low-pass) than the sound.
  const reflections: [number, number, Float32Array, Float32Array][] = [
    [0.0071, 0.16, dryLeft, right],
    [0.0123, 0.11, dryRight, left],
    [0.0189, 0.08, dryLeft, right],
    [0.0262, 0.05, dryRight, left],
  ];
  for (const [delay, gain, from, to] of reflections) {
    const d = Math.floor(delay * rate);
    let lp = 0;
    for (let i = d; i < n; i++) {
      lp += ((from[i - d] ?? 0) - lp) * 0.35;
      to[i] = (to[i] ?? 0) + lp * gain;
    }
  }
  // Fade the last 20 ms so the buffer can never end on a click.
  const tail = Math.floor(rate * 0.02);
  for (let i = 0; i < tail; i++) {
    const g = i / tail;
    const o = n - 1 - i;
    left[o] = (left[o] ?? 0) * g;
    right[o] = (right[o] ?? 0) * g;
  }
  return { left, right };
}

/** The strap's normalised speed (0–1, 1 at its fastest) at progress `p` through its swing. */
export function strapSpeed(p: number): number {
  if (p <= 0 || p >= 1) return 0;
  const x = p * SPEED_STEPS;
  const i = Math.floor(x);
  const a = SPEED_TABLE[i] ?? 0;
  const b = SPEED_TABLE[i + 1] ?? 0;
  return a + (b - a) * (x - i);
}

/** y at x on the strap's cubic-bezier easing (bisection: exact enough for sound). */
export function bezierAt(x: number): number {
  const [x1, y1, x2, y2] = STRAP_EASE;
  const curve = (t: number, a: number, b: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (curve(mid, x1, x2) < x) lo = mid;
    else hi = mid;
  }
  return curve((lo + hi) / 2, y1, y2);
}

// The speed curve, tabulated once: read per sample, it must be cheap.
const SPEED_STEPS = 256;
const SPEED_TABLE = (() => {
  const e = 0.5 / SPEED_STEPS;
  const raw = Array.from({ length: SPEED_STEPS + 1 }, (_, i) => {
    const p = i / SPEED_STEPS;
    return (bezierAt(Math.min(1, p + e)) - bezierAt(Math.max(0, p - e))) / (Math.min(1, p + e) - Math.max(0, p - e));
  });
  const peak = Math.max(...raw);
  return raw.map((v) => v / peak);
})();
