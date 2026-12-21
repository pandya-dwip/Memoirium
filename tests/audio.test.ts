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
