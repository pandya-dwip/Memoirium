import type { AtmospherePeriod, AtmospherePreference } from '@/types/settings.types';

/**
 * The light of the room by local time:
 *   morning 05:00–11:00 · afternoon 11:00–17:00 · evening 17:00–21:00 · night 21:00–05:00
 */
const STARTS: ReadonlyArray<[hour: number, period: AtmospherePeriod]> = [
  [5, 'morning'],
  [11, 'afternoon'],
  [17, 'evening'],
  [21, 'night'],
];

export function periodAt(date: Date): AtmospherePeriod {
  const hour = date.getHours();
  let current: AtmospherePeriod = 'night';
  for (const [start, period] of STARTS) if (hour >= start) current = period;
  return current;
}

/** The next moment the period changes after `date` (local time, so DST is respected). */
export function nextPeriodChange(date: Date): Date {
  for (const [start] of STARTS) {
    const candidate = new Date(date.getFullYear(), date.getMonth(), date.getDate(), start, 0, 0, 0);
    if (candidate > date) return candidate;
  }
  const [firstStart] = STARTS[0] ?? [5];
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, firstStart, 0, 0, 0);
}

export const resolveAtmosphere = (preference: AtmospherePreference, now: Date): AtmospherePeriod =>
  preference === 'auto' ? periodAt(now) : preference;

/**
 * Calls `onChange` whenever the period changes, using one timer aimed at the next boundary (no
 * polling). `recheck()` corrects for timers delayed while the device slept or the tab was hidden.
 */
export class AtmosphereClock {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private current: AtmospherePeriod;

  constructor(
    private readonly onChange: (period: AtmospherePeriod) => void,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.current = periodAt(this.now());
  }

  get period(): AtmospherePeriod {
    return this.current;
  }

  start(): void {
    this.recheck();
  }

  recheck(): void {
    const now = this.now();
    const period = periodAt(now);
    if (period !== this.current) {
      this.current = period;
      this.onChange(period);
    }
    if (this.timer) clearTimeout(this.timer);
    // A second past the boundary, so the new period has certainly begun.
    const wait = nextPeriodChange(now).getTime() - now.getTime() + 1000;
    this.timer = setTimeout(() => this.recheck(), Math.min(wait, 2 ** 31 - 1));
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
