/**
 * M3 writing: the repository calls behind the page, the v1 → v2 migration, the bookmark, and the
 * autosaver wired to the real repository (the same pairing `useDiary` uses) on fake IndexedDB.
 * Real timers with a short debounce: fake timers would also freeze fake-indexeddb's scheduling.
 */
import Dexie from 'dexie';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { db, MemoiriumDatabase } from '@/services/database/db';
import {
  countEntries,
  createEntry,
  getEntriesByDates,
  getEntryByDate,
  listEntryDatesInRange,
  syncEntry,
} from '@/services/database/diary.repository';
import { getSetting, setSetting } from '@/services/database/settings.repository';
import { EntryAutosaver, type SaveStatus } from '@/services/diary/autosave.service';
import type { DiaryDate, EntryDraft } from '@/types/diary.types';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const draft = (content: string, extra: Partial<EntryDraft> = {}): EntryDraft => ({
  content,
  mood: null,
  inkColor: 'classic-black',
  isSpecialMemory: false,
  specialTitle: '',
  ...extra,
});

beforeEach(async () => {
  await db.open();
  await Promise.all([db.entries.clear(), db.settings.clear()]);
});

afterAll(() => db.close());

describe('syncEntry (what autosave writes)', () => {
  it('creates the entry for a date on the first words', async () => {
    const entry = await syncEntry('2026-12-21', draft('First snow.'));
    expect(entry).toMatchObject({ date: '2026-12-21', content: 'First snow.', mood: null, inkColor: 'classic-black' });
    expect(entry?.createdAt).toBe(entry?.updatedAt);
    expect(await countEntries()).toBe(1);
  });

  it('updates in place: same id and createdAt, fresh updatedAt', async () => {
    const first = await syncEntry('2026-12-21', draft('First snow.'));
    await sleep(5);
    const second = await syncEntry('2026-12-21', draft('First snow. Then rain.'));
    expect(second?.id).toBe(first?.id);
    expect(second?.createdAt).toBe(first?.createdAt);
    expect(Date.parse(second?.updatedAt ?? '')).toBeGreaterThan(Date.parse(first?.updatedAt ?? ''));
    expect(await countEntries()).toBe(1);
  });

  it('saves mood and ink with the entry', async () => {
    await syncEntry('2026-12-21', draft('Home.', { mood: 'grateful', inkColor: 'vintage-red' }));
    expect(await getEntryByDate('2026-12-21')).toMatchObject({ mood: 'grateful', inkColor: 'vintage-red' });
  });

  it('keeps a mood-only page (a day felt, not written)', async () => {
    const entry = await syncEntry('2026-12-21', draft('', { mood: 'tired' }));
    expect(entry).toMatchObject({ content: '', mood: 'tired' });
  });

  it('never stores a blank page, and erasing a page back to blank removes its entry', async () => {
    expect(await syncEntry('2026-12-20', draft('   \n '))).toBeNull();
    expect(await countEntries()).toBe(0);

    await syncEntry('2026-12-21', draft('Something.'));
    expect(await syncEntry('2026-12-21', draft(''))).toBeNull();
    expect(await getEntryByDate('2026-12-21')).toBeUndefined();
  });

  it('writes nothing when nothing changed (updatedAt kept)', async () => {
    const first = await syncEntry('2026-12-21', draft('Same.'));
    await sleep(5);
    const again = await syncEntry('2026-12-21', draft('Same.'));
    expect(again?.updatedAt).toBe(first?.updatedAt);
  });

  it('never creates two entries for one date, even when writes race', async () => {
    await Promise.all([
      syncEntry('2026-12-21', draft('a')),
      syncEntry('2026-12-21', draft('b')),
      syncEntry('2026-12-21', draft('c')),
    ]);
    expect(await countEntries()).toBe(1);
    expect((await getEntryByDate('2026-12-21'))?.content).toBe('c');
  });

  it('validates the draft', async () => {
    await expect(syncEntry('2026-13-01', draft('x'))).rejects.toThrow();
    await expect(syncEntry('2026-12-21', { ...draft('x'), mood: 'meh' as never })).rejects.toThrow();
  });
});

describe('loading pages', () => {
  it('loads both pages of a spread at once; empty dates are simply absent', async () => {
    await createEntry('2026-12-21', { content: 'Monday' });
    const map = await getEntriesByDates(['2026-12-21', '2026-12-22']);
    expect(map.get('2026-12-21')?.content).toBe('Monday');
    expect(map.has('2026-12-22')).toBe(false);
  });

  it('lists the written dates of a month for the almanac', async () => {
    await createEntry('2026-11-30', { content: 'x' });
    await createEntry('2026-12-01', { content: 'x' });
    await createEntry('2026-12-31', { content: 'x' });
    await createEntry('2027-01-01', { content: 'x' });
    expect(await listEntryDatesInRange('2026-12-01', '2026-12-31')).toEqual(['2026-12-01', '2026-12-31']);
  });
});

describe('bookmark', () => {
  it('remembers the last visited date across closing and reopening the database', async () => {
    expect(await getSetting('lastVisitedDate')).toBeNull();
    await setSetting('lastVisitedDate', '2026-12-09');
    db.close();
    await db.open();
    expect(await getSetting('lastVisitedDate')).toBe('2026-12-09');
  });
});

describe('schema v1 → current migration', () => {
  it('maps the M1 moods and inks to the M3 vocabulary without losing entries', async () => {
    const name = 'memoirium-migration-test';
    const v1 = new Dexie(name);
    v1.version(1).stores({ entries: 'id, &date, mood, updatedAt', settings: 'key' });
    await v1.open();
    const base = { content: 'old', isSpecialMemory: false, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
    await v1.table('entries').bulkAdd([
      { ...base, id: 'a', date: '2026-01-01', mood: 'reflective', inkColor: 'sepia' },
      { ...base, id: 'b', date: '2026-01-02', mood: 'joyful', inkColor: 'oxblood' },
      { ...base, id: 'c', date: '2026-01-03', mood: null, inkColor: 'forest' },
      { ...base, id: 'd', date: '2026-01-04', mood: 'unknown-mood', inkColor: 'iron-gall' },
    ]);
    await v1.table('settings').put({ key: 'selectedInkColor', value: 'midnight-blue' });
    v1.close();

    const v2 = new MemoiriumDatabase(name);
    await v2.open();
    expect(v2.verno).toBe(3); // v1 → v2 → v3 in one open
    const entries = await v2.entries.orderBy('date').toArray();
    expect(entries.map((e) => [e.mood, e.inkColor])).toEqual([
      ['nostalgic', 'dark-brown'],
      ['happy', 'vintage-red'],
      [null, 'classic-black'],
      [null, 'classic-black'],
    ]);
    expect(entries.every((e) => e.content === 'old')).toBe(true);
    expect((await v2.settings.get('selectedInkColor'))?.value).toBe('royal-blue');
    v2.close();
    await Dexie.delete(name);
  });
});

describe('autosave against the real repository', () => {
  const DELAY = 25;

  function setup(options: { fail?: () => boolean } = {}) {
    const writes: string[] = [];
    const statuses: [DiaryDate, SaveStatus][] = [];
    const saver = new EntryAutosaver({
      delayMs: DELAY,
      save: async (date, d) => {
        if (options.fail?.()) throw new Error('disk full');
        writes.push(`${date}:${d.content}`);
        await syncEntry(date, d);
      },
      onStatus: (date, status) => statuses.push([date, status]),
    });
    return { saver, writes, statuses };
  }

  it('saves after a pause in typing, once, with the latest text', async () => {
    const { saver, writes } = setup();
    let text = '';
    for (const ch of 'Rapid typing.') {
      text += ch;
      saver.update('2026-12-21', draft(text));
    }
    expect(await countEntries()).toBe(0); // not on every keystroke
    await sleep(DELAY * 4);
    expect(writes).toEqual(['2026-12-21:Rapid typing.']);
    expect((await getEntryByDate('2026-12-21'))?.content).toBe('Rapid typing.');
  });

  it('flushes a pending page when the reader turns away mid-sentence', async () => {
    const { saver } = setup();
    saver.update('2026-12-21', draft('Left mid-'));
    saver.update('2026-12-19', draft('Another day'));
    expect(saver.hasUnsaved()).toBe(true);
    expect(await saver.flushAll()).toBe(true); // what a page turn does
    expect(saver.hasUnsaved()).toBe(false);
    const map = await getEntriesByDates(['2026-12-19', '2026-12-21']);
    expect(map.get('2026-12-21')?.content).toBe('Left mid-');
    expect(map.get('2026-12-19')?.content).toBe('Another day');
  });

  it('edits an existing entry without replacing it', async () => {
    const existing = await createEntry('2026-12-21', { content: 'Before.' });
    const { saver } = setup();
    saver.update('2026-12-21', draft('Before. After.'));
    await saver.flush('2026-12-21');
    const now = await getEntryByDate('2026-12-21');
    expect(now).toMatchObject({ id: existing.id, createdAt: existing.createdAt, content: 'Before. After.' });
    expect(await countEntries()).toBe(1);
  });

  it('saves a mood or ink change like any other edit', async () => {
    const { saver } = setup();
    saver.update('2026-12-21', draft('Walk.'));
    saver.update('2026-12-21', draft('Walk.', { mood: 'peaceful' }));
    saver.update('2026-12-21', draft('Walk.', { mood: 'peaceful', inkColor: 'royal-blue' }));
    await saver.flushAll();
    expect(await getEntryByDate('2026-12-21')).toMatchObject({ mood: 'peaceful', inkColor: 'royal-blue' });
  });

  it('keeps the words after a failed save and stores them on retry', async () => {
    let broken = true;
    const { saver, statuses } = setup({ fail: () => broken });
    saver.update('2026-12-21', draft('Precious words.'));
    expect(await saver.flush('2026-12-21')).toBe(false);
    expect(saver.statusOf('2026-12-21')).toBe('error');
    expect(saver.hasUnsaved()).toBe(true);
    expect(await countEntries()).toBe(0);

    broken = false;
    expect(await saver.flush('2026-12-21')).toBe(true); // "try again"
    expect((await getEntryByDate('2026-12-21'))?.content).toBe('Precious words.');
    expect(statuses.map(([, s]) => s)).toContain('error');
    expect(statuses.at(-1)?.[1]).toBe('saved');
  });

  it('restores the writing after the diary is closed and reopened', async () => {
    const { saver } = setup();
    saver.update('2026-12-21', draft('Still here tomorrow.', { mood: 'hopeful', inkColor: 'dark-brown' }));
    await saver.flushAll();
    saver.dispose();
    db.close();
    await db.open();
    const map = await getEntriesByDates(['2026-12-21', '2026-12-22']);
    expect(map.get('2026-12-21')).toMatchObject({ content: 'Still here tomorrow.', mood: 'hopeful', inkColor: 'dark-brown' });
    expect(map.has('2026-12-22')).toBe(false);
  });
});
