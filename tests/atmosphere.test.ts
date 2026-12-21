import { afterEach, describe, expect, it, vi } from 'vitest';
import { AtmosphereClock, nextPeriodChange, periodAt, resolveAtmosphere } from '@/services/atmosphere/atmosphere';

const at = (h: number, m = 0) => new Date(2026, 11, 21, h, m);

describe('time of day', () => {
  it('chooses morning, afternoon, evening and night by local time', () => {
    expect([4, 5, 10].map((h) => periodAt(at(h, 59)))).toEqual(['night', 'morning', 'morning']);
    expect([11, 16].map((h) => periodAt(at(h)))).toEqual(['afternoon', 'afternoon']);
    expect([17, 20].map((h) => periodAt(at(h)))).toEqual(['evening', 'evening']);
    expect([21, 23, 0].map((h) => periodAt(at(h)))).toEqual(['night', 'night', 'night']);
  });

  it('knows when the light changes next, across midnight', () => {
    expect(nextPeriodChange(at(9, 30))).toEqual(at(11));
    expect(nextPeriodChange(at(17))).toEqual(at(21));
    expect(nextPeriodChange(at(22))).toEqual(new Date(2026, 11, 22, 5));
    expect(nextPeriodChange(at(2))).toEqual(at(5));
  });

  it('lets a chosen light override the clock', () => {
    expect(resolveAtmosphere('auto', at(9))).toBe('morning');
    expect(resolveAtmosphere('night', at(9))).toBe('night');
    expect(resolveAtmosphere('afternoon', at(23))).toBe('afternoon');
  });
});

describe('AtmosphereClock', () => {
  afterEach(() => vi.useRealTimers());

  it('changes period by itself at the boundary, with one timer and no polling', () => {
    vi.useFakeTimers();
    vi.setSystemTime(at(16, 59));
    const changes: string[] = [];
    const clock = new AtmosphereClock((p) => changes.push(p));
    clock.start();
    expect(clock.period).toBe('afternoon');
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(30_000);
    expect(changes).toEqual([]);
    vi.advanceTimersByTime(60_000);
    expect(changes).toEqual(['evening']);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(4 * 3_600_000);
    expect(changes).toEqual(['evening', 'night']);
    clock.stop();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('catches up when rechecked after the device slept past a boundary', () => {
    vi.useFakeTimers();
    vi.setSystemTime(at(10));
    const changes: string[] = [];
    const clock = new AtmosphereClock((p) => changes.push(p));
    clock.start();
    vi.setSystemTime(at(18)); // the timer did not fire while asleep
    clock.recheck();
    expect(changes).toEqual(['evening']);
    clock.stop();
  });
});
