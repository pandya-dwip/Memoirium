import type { AmbientSound } from '@/types/settings.types';
import { renderClaspUnlock } from './clasp.sound';

/**
 * The diary's sounds, synthesised with the Web Audio API.
 *
 * Every sound is made on the device from shaped noise and a few tuned partials: paper rustle,
 * the brass clasp, leather and board, silk, a nib on paper, and four room ambiences. There are
 * no audio files to download, so sound works offline and nothing is streamed.
 *
 * Behaviour:
 * - No AudioContext exists until `unlock()` is called from a user gesture (autoplay rules), and
 *   nothing plays before that.
 * - Ambience fades in over 2.5 s (never starts at full volume) and fades out when turned off.
 * - One instance of each effect at a time: a new page turn replaces the one still sounding; the
 *   pen is rate-limited instead.
 * - `setHidden(true)` suspends the context while the tab is hidden; `dispose()` closes it.
 */

export type EffectName = 'claspUnlock' | 'claspLock' | 'coverOpen' | 'coverClose' | 'pageTurn' | 'ribbon' | 'pen';

export interface PlayOptions {
  /** Reduced motion: nothing visibly moves, so only the essential moment sounds (the clasp's latch). */
  brief?: boolean;
}

/** Rendered variants of the clasp, taken in turn so a repeat is never quite identical. */
const CLASP_VARIANTS = 3;

export interface AudioPreferences {
  effectsEnabled: boolean;
  effectsVolume: number;
  penEnabled: boolean;
  ambientEnabled: boolean;
  ambientSound: AmbientSound;
  ambientVolume: number;
}

/** Effects are mixed low: they accompany the book, they do not announce it. */
const EFFECTS_HEADROOM = 0.55;
const AMBIENT_HEADROOM = 0.5;
const AMBIENT_FADE_IN = 2.5;
const AMBIENT_FADE_OUT = 1.2;
const PEN_MIN_GAP = 0.09;

interface Voice {
  stop: () => void;
  endsAt: number;
}

interface AmbientVoice {
  sound: AmbientSound;
  gain: GainNode;
  stop: (fade: number) => void;
}

/** Deterministic pseudo-random numbers, so the generated ambiences are the same every time. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Blends the last `fade` samples into the first ones and trims them, so a loop has no seam. */
export function makeSeamless(data: Float32Array, fade: number): Float32Array {
  const length = data.length - fade;
  const out = data.slice(0, length);
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    out[i] = (data[i] ?? 0) * Math.sqrt(t) + (data[length + i] ?? 0) * Math.sqrt(1 - t);
  }
  return out;
}

/** For AudioContext promises that may reject only because the page is going away. */
const ignore = () => {};

export class AudioEngine {
  private ctx: AudioContext | null = null;
  /** Set when the browser cannot create an AudioContext; the diary is then silent. */
  private unavailable = false;
  private effectsBus: GainNode | null = null;
  private ambientBus: GainNode | null = null;
  private readonly voices = new Map<EffectName, Voice>();
  private ambient: AmbientVoice | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private prefs: AudioPreferences;
  private hidden = false;
  private disposed = false;
  // The first play takes variant 0, the first one prepared.
  private claspVariant = CLASP_VARIANTS - 1;

  constructor(
    initial: AudioPreferences,
    private readonly createContext: () => AudioContext = () => new AudioContext({ latencyHint: 'interactive' }),
  ) {
    this.prefs = initial;
  }

  /** True once a user gesture has allowed audio. */
  get unlocked(): boolean {
    return this.ctx !== null;
  }

  /** Call from a user gesture (click, key). Creates and resumes the context; starts ambience if on. */
  unlock(): void {
    if (this.disposed || this.unavailable) return;
    if (!this.ctx) {
      try {
        this.ctx = this.createContext();
      } catch (error) {
        // No Web Audio in this browser: stay silent for good, without retrying on every gesture.
        this.unavailable = true;
        if (import.meta.env.DEV) console.info('[memoirium] Audio is not available', error);
        return;
      }
      this.effectsBus = this.ctx.createGain();
      this.ambientBus = this.ctx.createGain();
      this.effectsBus.gain.value = this.effectsLevel();
      this.ambientBus.gain.value = this.ambientLevel();
      this.effectsBus.connect(this.ctx.destination);
      this.ambientBus.connect(this.ctx.destination);
      this.prepareClasp(this.ctx);
    }
    if (this.ctx.state === 'suspended' && !this.hidden) this.ctx.resume().catch(ignore);
    this.syncAmbient();
  }

  configure(next: AudioPreferences): void {
    this.prefs = next;
    const ctx = this.ctx;
    if (!ctx || !this.effectsBus || !this.ambientBus) return;
    this.effectsBus.gain.setTargetAtTime(this.effectsLevel(), ctx.currentTime, 0.05);
    this.ambientBus.gain.setTargetAtTime(this.ambientLevel(), ctx.currentTime, 0.2);
    if (!next.effectsEnabled) this.stopAllEffects();
    this.syncAmbient();
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    if (!this.ctx || this.ctx.state === 'closed') return;
    // These can reject when the page is being left (Firefox: "Navigated away from page"); harmless.
    if (hidden) this.ctx.suspend().catch(ignore);
    else this.ctx.resume().catch(ignore);
  }

  play(name: EffectName, options: PlayOptions = {}): void {
    const ctx = this.ctx;
    if (!ctx || !this.effectsBus || this.disposed || this.hidden || !this.prefs.effectsEnabled) return;
    if (name === 'pen' && !this.prefs.penEnabled) return;
    const now = ctx.currentTime;
    const playing = this.voices.get(name);
    if (playing && playing.endsAt > now) {
      if (name === 'pen') return; // a scratch is already sounding: let it finish
      playing.stop();
    }
    if (name === 'pen' && playing && now - playing.endsAt < PEN_MIN_GAP) return;
    const voice = this.synth(name, ctx, this.effectsBus, now, options);
    this.voices.set(name, voice);
  }

  dispose(): void {
    this.disposed = true;
    this.stopAllEffects();
    this.ambient?.stop(0);
    this.ambient = null;
    this.buffers.clear();
    if (this.ctx && this.ctx.state !== 'closed') this.ctx.close().catch(ignore);
    this.ctx = null;
  }

  // ───────────────────────── internals ─────────────────────────

  private effectsLevel(): number {
    return this.prefs.effectsEnabled ? clamp01(this.prefs.effectsVolume) * EFFECTS_HEADROOM : 0;
  }

  private ambientLevel(): number {
    return clamp01(this.prefs.ambientVolume) * AMBIENT_HEADROOM;
  }

  private stopAllEffects(): void {
    for (const voice of this.voices.values()) voice.stop();
    this.voices.clear();
  }

  private syncAmbient(): void {
    const ctx = this.ctx;
    if (!ctx || !this.ambientBus) return;
    const want = this.prefs.ambientEnabled ? this.prefs.ambientSound : null;
    if (this.ambient && this.ambient.sound === want) return;
    this.ambient?.stop(AMBIENT_FADE_OUT);
    this.ambient = want ? this.startAmbient(want, ctx, this.ambientBus) : null;
  }

  /** Mono/stereo noise buffer, cached by key. */
  private buffer(key: string, ctx: AudioContext, seconds: number, channels: number, fill: (data: Float32Array, channel: number, rate: number) => void): AudioBuffer {
    const cached = this.buffers.get(key);
    if (cached) return cached;
    const rate = ctx.sampleRate;
    const fade = Math.floor(rate * 0.4);
    const buffer = ctx.createBuffer(channels, Math.floor(rate * seconds) - fade, rate);
    for (let c = 0; c < channels; c++) {
      const raw = new Float32Array(Math.floor(rate * seconds));
      fill(raw, c, rate);
      buffer.copyToChannel(makeSeamless(raw, fade), c);
    }
    this.buffers.set(key, buffer);
    return buffer;
  }

  private whiteNoise(ctx: AudioContext): AudioBuffer {
    return this.buffer('white', ctx, 2, 1, (d, _c) => {
      const rnd = seeded(7);
      for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
    });
  }

  private brownNoise(ctx: AudioContext, key = 'brown', seconds = 4, channels = 1): AudioBuffer {
    return this.buffer(key, ctx, seconds, channels, (d, c) => {
      const rnd = seeded(11 + c);
      let last = 0;
      for (let i = 0; i < d.length; i++) {
        last = (last + 0.02 * (rnd() * 2 - 1)) / 1.02;
        d[i] = last * 3.5;
      }
    });
  }

  /** A noise source through a filter and an envelope; returns its gain for shaping. */
  private noiseVoice(ctx: AudioContext, out: AudioNode, buffer: AudioBuffer, type: BiquadFilterType, freq: number, q: number, start: number) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, start);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    src.connect(filter).connect(gain).connect(out);
    // Random offset into the noise so repeated sounds are never identical.
    src.start(start, Math.random() * Math.max(0, buffer.duration - 1));
    return { src, filter, gain };
  }

  private tone(ctx: AudioContext, out: AudioNode, freq: number, start: number, peak: number, decay: number, type: OscillatorType = 'sine') {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + decay);
    osc.connect(gain).connect(out);
    osc.start(start);
    osc.stop(start + decay + 0.05);
    return osc;
  }

  /**
   * Renders the clasp's variants ahead of time, one per task, so that undoing the clasp never
   * waits for (or stalls the animation with) the 10–30 ms a render takes.
   */
  private prepareClasp(ctx: AudioContext): void {
    for (let variant = 0; variant < CLASP_VARIANTS; variant++) {
      setTimeout(() => {
        if (!this.disposed && this.ctx === ctx) this.claspBuffer(ctx, false, variant);
      }, variant * 30);
    }
  }

  /** The clasp unlocking, rendered once per variant (see clasp.sound.ts) and cached. */
  private claspBuffer(ctx: AudioContext, brief: boolean, variant: number): AudioBuffer {
    const key = `clasp-unlock-${brief ? 'brief' : 'full'}-${variant}`;
    const cached = this.buffers.get(key);
    if (cached) return cached;
    const { left, right } = renderClaspUnlock(ctx.sampleRate, seeded(41 + variant * 7), brief);
    const buffer = ctx.createBuffer(2, left.length, ctx.sampleRate);
    buffer.copyToChannel(left, 0);
    buffer.copyToChannel(right, 1);
    this.buffers.set(key, buffer);
    return buffer;
  }

  private synth(name: EffectName, ctx: AudioContext, bus: GainNode, t: number, options: PlayOptions = {}): Voice {
    const sources: AudioScheduledSourceNode[] = [];
    const out = ctx.createGain();
    out.connect(bus);
    let length = 0.3;
    const white = this.whiteNoise(ctx);

    /** A short burst of filtered noise: the body of most paper and brass sounds. */
    const burst = (at: number, type: BiquadFilterType, freq: number, q: number, peak: number, attack: number, decay: number) => {
      const v = this.noiseVoice(ctx, out, white, type, freq, q, at);
      v.gain.gain.linearRampToValueAtTime(peak, at + attack);
      v.gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
      v.src.stop(at + attack + decay + 0.05);
      sources.push(v.src);
      return v;
    };

    switch (name) {
      case 'pageTurn': {
        // A leaf lifting: a soft swell of paper noise whose colour rises as the sheet bends, a
        // few fibrous flutters, then the light slap of the page landing.
        length = 0.75;
        const body = this.noiseVoice(ctx, out, white, 'bandpass', 900, 0.8, t);
        body.filter.frequency.exponentialRampToValueAtTime(3200, t + 0.32);
        body.filter.frequency.exponentialRampToValueAtTime(1500, t + 0.62);
        body.gain.gain.linearRampToValueAtTime(0.22, t + 0.12);
        for (let i = 0; i < 6; i++) {
          const at = t + 0.12 + i * 0.07 + Math.random() * 0.03;
          body.gain.gain.linearRampToValueAtTime(0.16 + Math.random() * 0.12, at);
        }
        body.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.66);
        body.src.stop(t + 0.7);
        sources.push(body.src);
        burst(t + 0.58, 'highpass', 2200, 0.7, 0.16, 0.004, 0.06);
        burst(t + 0.58, 'lowpass', 500, 0.7, 0.18, 0.004, 0.1);
        break;
      }
      case 'claspUnlock': {
        // Latch, cam, leather and the brass end on the desk, each on its moment of the animation.
        this.claspVariant = (this.claspVariant + 1) % CLASP_VARIANTS;
        const buffer = this.claspBuffer(ctx, options.brief ?? false, this.claspVariant);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(out);
        src.start(t);
        sources.push(src);
        length = buffer.duration;
        break;
      }
      case 'claspLock': {
        // Brass: a tick of the boss, a short metallic ring.
        const pitch = 0.86;
        length = 0.5;
        const at = t + 0.05;
        burst(at, 'highpass', 3500, 0.8, 0.28, 0.001, 0.025);
        sources.push(this.tone(ctx, out, 1870 * pitch, at, 0.05, 0.09));
        sources.push(this.tone(ctx, out, 2990 * pitch, at, 0.035, 0.07));
        sources.push(this.tone(ctx, out, 4410 * pitch, at, 0.02, 0.05));
        break;
      }
      case 'coverOpen': {
        // Leather and board: a low creak of the hinge and the air moving under the cover.
        length = 1.6;
        const creak = ctx.createOscillator();
        creak.type = 'sawtooth';
        creak.frequency.setValueAtTime(26, t);
        creak.frequency.linearRampToValueAtTime(41, t + 0.7);
        const creakFilter = ctx.createBiquadFilter();
        creakFilter.type = 'bandpass';
        creakFilter.frequency.value = 650;
        creakFilter.Q.value = 2.5;
        const creakGain = ctx.createGain();
        creakGain.gain.setValueAtTime(0, t);
        creakGain.gain.linearRampToValueAtTime(0.05, t + 0.15);
        creakGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
        creak.connect(creakFilter).connect(creakGain).connect(out);
        creak.start(t);
        creak.stop(t + 0.85);
        sources.push(creak);
        const air = this.noiseVoice(ctx, out, white, 'lowpass', 420, 0.5, t);
        air.filter.frequency.linearRampToValueAtTime(900, t + 0.8);
        air.gain.gain.linearRampToValueAtTime(0.14, t + 0.6);
        air.gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
        air.src.stop(t + 1.55);
        sources.push(air.src);
        break;
      }
      case 'coverClose': {
        // The board coming down: a breath of air, then a soft, low thump.
        length = 1.2;
        const air = this.noiseVoice(ctx, out, white, 'lowpass', 700, 0.5, t);
        air.gain.gain.linearRampToValueAtTime(0.1, t + 0.7);
        air.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
        air.src.stop(t + 1);
        sources.push(air.src);
        const land = t + 0.85;
        const thump = ctx.createOscillator();
        thump.frequency.setValueAtTime(95, land);
        thump.frequency.exponentialRampToValueAtTime(48, land + 0.2);
        const thumpGain = ctx.createGain();
        thumpGain.gain.setValueAtTime(0, land);
        thumpGain.gain.linearRampToValueAtTime(0.32, land + 0.004);
        thumpGain.gain.exponentialRampToValueAtTime(0.0001, land + 0.3);
        thump.connect(thumpGain).connect(out);
        thump.start(land);
        thump.stop(land + 0.32);
        sources.push(thump);
        burst(land, 'lowpass', 600, 0.7, 0.2, 0.003, 0.12);
        break;
      }
      case 'ribbon': {
        // Silk drawn across paper: a brief, airy swish.
        length = 0.35;
        const swish = burst(t, 'bandpass', 3800, 1.2, 0.09, 0.06, 0.24);
        swish.filter.frequency.exponentialRampToValueAtTime(6200, t + 0.25);
        break;
      }
      case 'pen': {
        // A nib on paper: a tiny, varied scratch. Very quiet, and rate-limited by `play`.
        length = 0.07;
        burst(t, 'bandpass', 4200 + Math.random() * 2600, 1.4, 0.035 + Math.random() * 0.02, 0.006, 0.045 + Math.random() * 0.02);
        break;
      }
    }

    const endsAt = t + length;
    return {
      endsAt,
      stop: () => {
        const now = ctx.currentTime;
        out.gain.setTargetAtTime(0, now, 0.015);
        for (const source of sources) {
          try {
            source.stop(now + 0.08);
          } catch {
            // already stopped
          }
        }
      },
    };
  }

  private startAmbient(sound: AmbientSound, ctx: AudioContext, bus: GainNode): AmbientVoice {
    const t = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(1, t + AMBIENT_FADE_IN);
    gain.connect(bus);
    const sources: AudioScheduledSourceNode[] = [];
    const loop = (buffer: AudioBuffer, ...chain: AudioNode[]) => {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      let node: AudioNode = src;
      for (const next of chain) node = node.connect(next);
      node.connect(gain);
      src.start(t);
      sources.push(src);
    };
    const filter = (type: BiquadFilterType, freq: number, q = 0.7) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      return f;
    };
    const level = (value: number) => {
      const g = ctx.createGain();
      g.gain.value = value;
      return g;
    };
    const lfo = (target: AudioParam, rate: number, depth: number) => {
      const osc = ctx.createOscillator();
      osc.frequency.value = rate;
      const amount = level(depth);
      osc.connect(amount).connect(target);
      osc.start(t);
      sources.push(osc);
    };

    switch (sound) {
      case 'rain': {
        // Steady rain on a window: a wash of filtered noise with thousands of tiny drops baked in.
        const rain = this.buffer('rain', ctx, 12, 2, (d, c, rate) => {
          const rnd = seeded(101 + c);
          for (let i = 0; i < d.length; i++) d[i] = (rnd() * 2 - 1) * 0.22;
          const drops = Math.floor(d.length / rate) * 140;
          for (let k = 0; k < drops; k++) {
            const at = Math.floor(rnd() * d.length);
            const amp = 0.15 + rnd() * rnd() * 0.7;
            const len = Math.floor(rate * (0.002 + rnd() * 0.006));
            for (let j = 0; j < len && at + j < d.length; j++) d[at + j] = (d[at + j] ?? 0) + (rnd() * 2 - 1) * amp * Math.exp(-j / (len / 4));
          }
        });
        loop(rain, filter('highpass', 350), filter('lowpass', 6500), level(0.55));
        loop(this.brownNoise(ctx, 'rain-bed', 6, 2), filter('lowpass', 900), level(0.35));
        break;
      }
      case 'wind': {
        // Wind outside: deep noise whose colour and strength drift slowly, never in a pattern.
        const band = filter('bandpass', 480, 0.9);
        const swell = level(0.5);
        loop(this.brownNoise(ctx, 'wind', 9, 2), band, swell);
        lfo(band.frequency, 0.071, 220);
        lfo(swell.gain, 0.113, 0.22);
        const whistle = filter('bandpass', 1400, 6);
        const whistleLevel = level(0.06);
        loop(this.whiteNoise(ctx), whistle, whistleLevel);
        lfo(whistle.frequency, 0.05, 300);
        lfo(whistleLevel.gain, 0.09, 0.05);
        break;
      }
      case 'fireplace': {
        // A low fire: the rumble of the flames, with crackles and the odd pop baked in.
        loop(this.brownNoise(ctx, 'fire-bed', 7, 2), filter('lowpass', 520), level(0.55));
        const crackle = this.buffer('crackle', ctx, 11, 2, (d, c, rate) => {
          const rnd = seeded(303 + c);
          let at = 0;
          while (at < d.length) {
            at += Math.floor(rate * (0.02 + rnd() * rnd() * 0.5));
            const cluster = 1 + Math.floor(rnd() * 4);
            for (let n = 0; n < cluster; n++) {
              const start = at + Math.floor(rnd() * rate * 0.03);
              const amp = 0.1 + rnd() * rnd() * 0.9;
              const len = Math.floor(rate * (0.001 + rnd() * 0.004));
              for (let j = 0; j < len && start + j < d.length; j++) d[start + j] = (d[start + j] ?? 0) + (rnd() * 2 - 1) * amp * Math.exp(-j / (len / 3));
            }
          }
        });
        loop(crackle, filter('highpass', 700), filter('lowpass', 7000), level(0.5));
        break;
      }
      case 'night': {
        // A still night: the faintest air, and two crickets in the garden, left and right.
        loop(this.brownNoise(ctx, 'night-bed', 8, 2), filter('lowpass', 380), level(0.22));
        const crickets = this.buffer('crickets', ctx, 14, 2, (d, c, rate) => {
          const rnd = seeded(505 + c);
          const freq = c === 0 ? 4650 : 4320;
          let at = Math.floor(rnd() * rate);
          while (at < d.length) {
            for (let pulse = 0; pulse < 3; pulse++) {
              const start = at + Math.floor(pulse * rate * 0.045);
              const len = Math.floor(rate * 0.022);
              for (let j = 0; j < len && start + j < d.length; j++) {
                const env = Math.sin((Math.PI * j) / len);
                d[start + j] = (d[start + j] ?? 0) + Math.sin((2 * Math.PI * freq * j) / rate) * env * 0.12;
              }
            }
            at += Math.floor(rate * (0.9 + rnd() * 0.9));
          }
        });
        loop(crickets, filter('bandpass', 4500, 1.5), level(0.6));
        break;
      }
    }

    return {
      sound,
      gain,
      stop: (fade) => {
        const now = ctx.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + fade);
        for (const source of sources) {
          try {
            source.stop(now + fade + 0.05);
          } catch {
            // already stopped
          }
        }
        setTimeout(() => gain.disconnect(), (fade + 0.2) * 1000);
      },
    };
  }
}

function clamp01(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}
