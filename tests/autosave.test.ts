import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EntryAutosaver, type SaveStatus } from '@/services/diary/autosave.service';
import type { DiaryDate, EntryDraft } from '@/types/diary.types';

const draft = (content: string, extra: Partial<EntryDraft> = {}): EntryDraft => ({
  content,
  mood: null,
  inkColor: 'classic-black',
  isSpecialMemory: false,
  specialTitle: '',
  ...extra,
});

/** A fake store whose writes can be held open, to reproduce slow or overlapping saves. */
function fakeStore() {
  const writes: { date: DiaryDate; draft: EntryDraft }[] = [];
  const stored = new Map<DiaryDate, EntryDraft>();
  let hold: Promise<void> | null = null;
  let release = () => {};
  let failNext = 0;
  return {
    writes,
    stored,
    holdWrites() {
      hold = new Promise((r) => (release = r));
    },
    releaseWrites() {
      release();
      hold = null;
    },
    failNextWrites(n: number) {
      failNext = n;
    },
    save: async (date: DiaryDate, d: EntryDraft) => {
      writes.push({ date, draft: d });
      if (hold) await hold;
      if (failNext > 0) {
        failNext -= 1;
        throw new Error('disk full');
      }
      stored.set(date, d);
    },
  };
}

describe('EntryAutosaver', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('debounces: rapid typing produces one write with the final text', async () => {
    const store = fakeStore();
    const saver = new EntryAutosaver({ delayMs: 800, save: store.save });
    let text = '';
    for (const ch of 'Dear diary, today was long.') {
      text += ch;
      saver.update('2026-12-21', draft(text));
      await vi.advanceTimersByTimeAsync(50); // typing faster than the quiet period
    }
    expect(store.writes).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(800);
    expect(store.writes).toHaveLength(1);
    expect(store.stored.get('2026-12-21')?.content).toBe('Dear diary, today was long.');
    expect(saver.hasUnsaved()).toBe(false);
  });

  it('reports pending → saving → saved', async () => {
    const statuses: SaveStatus[] = [];
    const store = fakeStore();
    const saver = new EntryAutosaver({ delayMs: 100, save: store.save, onStatus: (_d, s) => statuses.push(s) });
    saver.update('2026-12-21', draft('a'));
    await vi.advanceTimersByTimeAsync(100);
    expect(statuses).toEqual(['pending', 'saving', 'saved']);
  });

  it('flush writes immediately without waiting for the quiet period (navigation, closing)', async () => {
    const store = fakeStore();
    const saver = new EntryAutosaver({ delayMs: 10_000, save: store.save });
    saver.update('2026-12-21', draft('unsaved words'));
    await expect(saver.flush('2026-12-21')).resolves.toBe(true);
    expect(store.stored.get('2026-12-21')?.content).toBe('unsaved words');
    // The cancelled timer must not write again later.
    await vi.advanceTimersByTimeAsync(10_000);
    expect(store.writes).toHaveLength(1);
  });

  it('never lets an older draft overwrite a newer one, even when writes are slow', async () => {
    const store = fakeStore();
    const saver = new EntryAutosaver({ delayMs: 100, save: store.save });
    store.holdWrites();
    saver.update('2026-12-21', draft('first'));
    await vi.advanceTimersByTimeAsync(100); // write of "first" starts and hangs
    saver.update('2026-12-21', draft('second'));
    const flushSecond = saver.flush('2026-12-21'); // queued behind the running write
    saver.update('2026-12-21', draft('third'));
    const flushThird = saver.flush('2026-12-21');
    store.releaseWrites();
    await Promise.all([flushSecond, flushThird]);
    // Writes ran in order, and the queued ones collapsed into a single write of the latest text.
    expect(store.writes.map((w) => w.draft.content)).toEqual(['first', 'third']);
    expect(store.stored.get('2026-12-21')?.content).toBe('third');
    expect(saver.hasUnsaved()).toBe(false);
  });

  it('keeps dates independent', async () => {
    const store = fakeStore();
    const saver = new EntryAutosaver({ delayMs: 100, save: store.save });
    saver.update('2026-12-20', draft('left page'));
    saver.update('2026-12-21', draft('right page', { mood: 'hopeful', inkColor: 'royal-blue' }));
    await vi.advanceTimersByTimeAsync(100);
    expect(store.stored.get('2026-12-20')).toEqual(draft('left page'));
    expect(store.stored.get('2026-12-21')).toEqual(draft('right page', { mood: 'hopeful', inkColor: 'royal-blue' }));
  });

  it('on failure keeps the draft, reports an error, and saves it on retry', async () => {
    const statuses: SaveStatus[] = [];
    const store = fakeStore();
    const saver = new EntryAutosaver({ delayMs: 100, save: store.save, onStatus: (_d, s) => statuses.push(s) });
    store.failNextWrites(1);
    saver.update('2026-12-21', draft('precious words'));
    await vi.advanceTimersByTimeAsync(100);
    expect(statuses.at(-1)).toBe('error');
    expect(saver.hasUnsaved()).toBe(true);
    expect(store.stored.has('2026-12-21')).toBe(false);

    await expect(saver.flush('2026-12-21')).resolves.toBe(true); // retry
    expect(store.stored.get('2026-12-21')?.content).toBe('precious words');
    expect(statuses.at(-1)).toBe('saved');
  });

  it('after a failure, the next change also retries automatically', async () => {
    const store = fakeStore();
    const saver = new EntryAutosaver({ delayMs: 100, save: store.save });
    store.failNextWrites(1);
    saver.update('2026-12-21', draft('one'));
    await vi.advanceTimersByTimeAsync(100);
    saver.update('2026-12-21', draft('one two'));
    await vi.advanceTimersByTimeAsync(100);
    expect(store.stored.get('2026-12-21')?.content).toBe('one two');
    expect(saver.statusOf('2026-12-21')).toBe('saved');
  });

  it('flushAll saves every pending date and reports whether all succeeded', async () => {
    const store = fakeStore();
    const saver = new EntryAutosaver({ delayMs: 10_000, save: store.save });
    saver.update('2026-12-20', draft('a'));
    saver.update('2026-12-21', draft('b'));
    await expect(saver.flushAll()).resolves.toBe(true);
    expect(store.stored.size).toBe(2);

    store.failNextWrites(1);
    saver.update('2026-12-22', draft('c'));
    await expect(saver.flushAll()).resolves.toBe(false);
    expect(saver.hasUnsaved()).toBe(true);
  });
});
