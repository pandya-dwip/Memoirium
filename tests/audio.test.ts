/**
 * The sound engine against a recording stand-in for the Web Audio API (Node has none).
 * Checks behaviour, not timbre: when a context exists, what plays, volumes, fades, overlap,
 * suspension and cleanup.
 */
import { describe, expect, it, vi } from 'vitest';
import { AudioEngine, makeSeamless, type AudioPreferences } from '@/services/audio/audio.service';

class FakeParam {
  value = 0;
  readonly events: [string, number, number][] = [];
  setValueAtTime(v: number, t: number) {
    this.events.push(['set', v, t]);
    this.value = v;
    return this;
  }
  linearRampToValueAtTime(v: number, t: number) {
    this.events.push(['linear', v, t]);
    return this;
  }
  exponentialRampToValueAtTime(v: number, t: number) {
    this.events.push(['exp', v, t]);
    return this;
  }
  setTargetAtTime(v: number, t: number) {
    this.events.push(['target', v, t]);
    this.value = v;
    return this;
  }
  cancelScheduledValues() {
    return this;
  }
}

class FakeNode {
  connect<T>(next: T): T {
    return next;
  }
  disconnect() {}
}

class FakeSource extends FakeNode {
  static started = 0;
  static stopped = 0;
  buffer: unknown = null;
  loop = false;
  readonly frequency = new FakeParam();
  type = 'sine';
  start() {
    FakeSource.started += 1;
  }
  stop() {
    FakeSource.stopped += 1;
  }
}

class FakeContext {
  state: 'running' | 'suspended' | 'closed' = 'suspended';
  currentTime = 0;
  readonly sampleRate = 8000;
  readonly destination = new FakeNode();
  readonly gains: { gain: FakeParam }[] = [];
  readonly resume = vi.fn(async () => {
    this.state = 'running';
  });
  readonly suspend = vi.fn(async () => {
    this.state = 'suspended';
  });
  readonly close = vi.fn(async () => {
    this.state = 'closed';
  });
  createGain() {
    const node = Object.assign(new FakeNode(), { gain: new FakeParam() });
    this.gains.push(node);
    return node;
  }
  createBufferSource() {
    return new FakeSource();
  }
  createOscillator() {
    return new FakeSource();
  }
  createBiquadFilter() {
    return Object.assign(new FakeNode(), { type: 'lowpass', frequency: new FakeParam(), Q: new FakeParam() });
  }
  createBuffer(channels: number, length: number, sampleRate: number) {
    return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, copyToChannel: () => {} };
  }
}

const prefs = (over: Partial<AudioPreferences> = {}): AudioPreferences => ({
  effectsEnabled: true,
  effectsVolume: 0.5,
  penEnabled: false,
  ambientEnabled: false,
  ambientSound: 'rain',
  ambientVolume: 0.4,
  ...over,
});

function setup(over: Partial<AudioPreferences> = {}) {
  const ctx = new FakeContext();
  const create = vi.fn(() => ctx as unknown as AudioContext);
  const engine = new AudioEngine(prefs(over), create);
  return { ctx, create, engine };
}

describe('AudioEngine', () => {
  it('makes no sound and no AudioContext before a user gesture', () => {
    const { create, engine } = setup({ ambientEnabled: true });
    engine.play('pageTurn');
    engine.configure(prefs({ ambientEnabled: true }));
    expect(create).not.toHaveBeenCalled();
    expect(engine.unlocked).toBe(false);
  });

  it('creates and resumes one context on the first gesture, once', () => {
    const { ctx, create, engine } = setup();
    engine.unlock();
    engine.unlock();
    expect(create).toHaveBeenCalledTimes(1);
    expect(ctx.resume).toHaveBeenCalled();
  });

  it('plays interaction sounds only while they are switched on', () => {
    const { engine } = setup();
    engine.unlock();
    const before = FakeSource.started;
    engine.play('claspUnlock');
    expect(FakeSource.started).toBeGreaterThan(before);
    engine.configure(prefs({ effectsEnabled: false }));
    const after = FakeSource.started;
    engine.play('pageTurn');
    expect(FakeSource.started).toBe(after);
  });

  it('never stacks the same sound: a new page turn replaces the one still sounding', () => {
    const { engine } = setup();
    engine.unlock();
    engine.play('pageTurn');
    const stopped = FakeSource.stopped;
    engine.play('pageTurn');
    expect(FakeSource.stopped).toBeGreaterThan(stopped);
  });

  it('keeps the pen silent unless chosen, and rate-limits it', () => {
    const { ctx, engine } = setup();
    engine.unlock();
    let started = FakeSource.started;
    engine.play('pen');
    expect(FakeSource.started).toBe(started);
    engine.configure(prefs({ penEnabled: true }));
    engine.play('pen');
    expect(FakeSource.started).toBeGreaterThan(started);
    started = FakeSource.started;
    engine.play('pen'); // same instant: ignored
    expect(FakeSource.started).toBe(started);
    ctx.currentTime += 1;
    engine.play('pen');
    expect(FakeSource.started).toBeGreaterThan(started);
  });

  it('fades ambience in from silence and out when switched off; volumes stay separate', () => {
    const { ctx, engine } = setup({ ambientEnabled: true, ambientVolume: 0.8, effectsVolume: 0.2 });
    engine.unlock();
    const [effectsBus, ambientBus] = ctx.gains;
    expect(effectsBus?.gain.value).toBeCloseTo(0.2 * 0.55);
    expect(ambientBus?.gain.value).toBeCloseTo(0.8 * 0.5);
    const fade = ctx.gains[2]?.gain;
    expect(fade?.events[0]).toEqual(['set', 0, 0]);
    expect(fade?.events[1]).toEqual(['linear', 1, 2.5]);

    engine.configure(prefs({ ambientEnabled: true, ambientVolume: 0.1, effectsVolume: 0.2 }));
    expect(ambientBus?.gain.value).toBeCloseTo(0.05);
    expect(effectsBus?.gain.value).toBeCloseTo(0.11);

    ctx.currentTime = 10;
    engine.configure(prefs({ ambientEnabled: false }));
    expect(fade?.events.at(-1)).toEqual(['linear', 0, 11.2]);
  });

  it('switches ambience by fading one out and the next in', () => {
    const { ctx, engine } = setup({ ambientEnabled: true, ambientSound: 'rain' });
    engine.unlock();
    const gainsBefore = ctx.gains.length;
    engine.configure(prefs({ ambientEnabled: true, ambientSound: 'fireplace' }));
    expect(ctx.gains.length).toBeGreaterThan(gainsBefore);
    engine.configure(prefs({ ambientEnabled: true, ambientSound: 'fireplace' }));
    const unchanged = ctx.gains.length;
    engine.configure(prefs({ ambientEnabled: true, ambientSound: 'fireplace', ambientVolume: 0.2 }));
    expect(ctx.gains.length).toBe(unchanged); // a volume change does not restart it
  });

  it('suspends while the tab is hidden and stays silent then', () => {
    const { ctx, engine } = setup();
    engine.unlock();
    engine.setHidden(true);
    expect(ctx.suspend).toHaveBeenCalled();
    const started = FakeSource.started;
    engine.play('ribbon');
    expect(FakeSource.started).toBe(started);
    engine.setHidden(false);
    expect(ctx.resume).toHaveBeenCalledTimes(2);
  });

  it('closes the context and plays nothing after dispose', () => {
    const { ctx, engine } = setup({ ambientEnabled: true });
    engine.unlock();
    engine.dispose();
    expect(ctx.close).toHaveBeenCalled();
    const started = FakeSource.started;
    engine.unlock();
    engine.play('pageTurn');
    expect(FakeSource.started).toBe(started);
  });

  it('survives a browser without Web Audio, quietly and without retrying', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn');
    const create = vi.fn(() => {
      throw new ReferenceError("Can't find variable: AudioContext");
    });
    const engine = new AudioEngine(prefs(), create);
    expect(() => engine.unlock()).not.toThrow();
    expect(() => engine.unlock()).not.toThrow();
    expect(() => engine.play('pageTurn')).not.toThrow();
    expect(create).toHaveBeenCalledTimes(1);
    expect(warn).not.toHaveBeenCalled();
    info.mockRestore();
    warn.mockRestore();
  });

  it('blends loop ends so ambience has no seam', () => {
    const data = Float32Array.from({ length: 10 }, (_, i) => i);
    const out = makeSeamless(data, 4);
    expect(out).toHaveLength(6);
    expect(out[0]).toBeCloseTo(6); // starts where the tail left off
    expect(out[5]).toBe(5);
  });
});

describe('the clasp unlocking', () => {
  // Real easings and timings of the clasp animation: the sound must stay on them.
  const curve = (x1: number, y1: number, x2: number, y2: number) => (x: number) => {
    const c = (t: number, a: number, b: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 50; i++) {
      const mid = (lo + hi) / 2;
      if (c(mid, x1, x2) < x) lo = mid;
      else hi = mid;
    }
    return c((lo + hi) / 2, y1, y2);
  };

  it('places each layer on its moment of the clasp animation', async () => {
    const { TIMING, EASE } = await import('@/components/diary/diary.motion');
    const { CLASP_UNLOCK_TIMES: T } = await import('@/services/audio/clasp.sound');
    const back = curve(0.33, 1.53, 0.69, 0.99); // framer-motion backOut, used by the boss
    const lift = curve(...EASE.lift);
    const first = (f: (x: number) => number, y: number) => {
      for (let i = 0; i <= 2000; i++) if (f(i / 2000) >= y) return i / 2000;
      return 1;
    };
    const knobStart = 0.06;
    expect(T.release).toBeCloseTo(knobStart + first(back, 1) * TIMING.knobTurn, 2); // boss passes 90°
    let peak = 0;
    for (let i = 0; i <= 2000; i++) if (back(i / 2000) > back(peak)) peak = i / 2000;
    expect(T.stop).toBeCloseTo(knobStart + peak * TIMING.knobTurn, 2); // boss at its stop
    expect(T.strapStart).toBeCloseTo(Math.max(TIMING.claspPress, knobStart + TIMING.knobTurn), 2);
    expect(T.strapDuration).toBe(TIMING.strapSwing);
    expect(T.landing).toBeCloseTo(T.strapStart + first(lift, 0.97) * TIMING.strapSwing, 2); // end meets the desk
    expect(T.landing + 0.3).toBeLessThan(T.strapStart + TIMING.strapSwing + 0.15); // rattle fades as the cover starts
  });

  it('renders a clean, cohesive sound whose loudest moment is the latch', async () => {
    const { renderClaspUnlock, CLASP_UNLOCK_TIMES: T } = await import('@/services/audio/clasp.sound');
    const rate = 48000;
    let s = 3;
    const rng = () => ((s = (s * 16807) % 2147483647), s / 2147483647);
    const { left, right } = renderClaspUnlock(rate, rng);
    let peak = 0;
    let peakAt = 0;
    for (let i = 0; i < left.length; i++) {
      const a = Math.max(Math.abs(left[i] ?? 0), Math.abs(right[i] ?? 0));
      expect(Number.isFinite(a)).toBe(true);
      if (a > peak) [peak, peakAt] = [a, i / rate];
    }
    expect(peak).toBeLessThan(0.5);
    expect(Math.abs(peakAt - (T.release + 0.016))).toBeLessThan(0.03);
    const rms = (from: number, to: number) => {
      let e = 0;
      for (let i = Math.floor(from * rate); i < to * rate; i++) e += (right[i] ?? 0) ** 2;
      return Math.sqrt(e / ((to - from) * rate));
    };
    const latch = rms(T.release, T.release + 0.06);
    // Every layer is there, and quieter than the latch.
    for (const [from, to] of [[0.12, 0.23], [0.56, 0.68], [0.75, 1.05], [T.landing, T.landing + 0.1]] as const) {
      const layer = rms(from, to);
      expect(layer).toBeGreaterThan(latch / 100);
      expect(layer).toBeLessThan(latch / 2);
    }
    expect(Math.abs(left.at(-1) ?? 1)).toBeLessThan(1e-4); // ends in silence, no click
  });

  it('with reduced motion plays only the latch, at once', async () => {
    const { renderClaspUnlock } = await import('@/services/audio/clasp.sound');
    const { left } = renderClaspUnlock(48000, () => 0.5, true);
    expect(left.length / 48000).toBeLessThan(0.6);
    let peakAt = 0;
    left.forEach((v, i) => {
      if (Math.abs(v) > Math.abs(left[peakAt] ?? 0)) peakAt = i;
    });
    expect(peakAt / 48000).toBeLessThan(0.05);
  });

  it('plays as one rendered voice, replaced (not stacked) by a repeat, and silent when muted', () => {
    const { ctx, engine } = setup();
    engine.unlock();
    const buffers = ctx.gains.length;
    engine.play('claspUnlock');
    const stopped = FakeSource.stopped;
    engine.play('claspUnlock');
    expect(FakeSource.stopped).toBeGreaterThan(stopped);
    expect(ctx.gains.length).toBeGreaterThan(buffers);
    engine.configure(prefs({ effectsEnabled: false }));
    const started = FakeSource.started;
    engine.play('claspUnlock');
    engine.play('claspUnlock', { brief: true });
    expect(FakeSource.started).toBe(started);
  });
});
