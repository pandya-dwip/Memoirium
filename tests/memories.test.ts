/**
 * M4 memories: photographs (repository and preparation), special memories, the almanac's marks,
 * settings persistence and the v2 → v3 migration, on fake IndexedDB.
 */
import Dexie from 'dexie';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_CONFIG, DEFAULT_SETTINGS } from '@/app/app.config';
import { db, MemoiriumDatabase } from '@/services/database/db';
import {
  countEntries,
  createEntry,
  getEntryByDate,
  listEntryMarksInRange,
  syncEntry,
} from '@/services/database/diary.repository';
import { addPhoto, getPhotoImage, listPhotosByDates, removePhoto } from '@/services/database/photo.repository';
import { getAllSettings, updateSettings } from '@/services/database/settings.repository';
import { checkPhotoFile, fitWithin, needsReencode, PhotoError, processPhoto, type ProcessedPhoto } from '@/services/photos/photo.service';
import type { EntryDraft } from '@/types/diary.types';

const image = (bytes: number, type = 'image/jpeg') => new Blob([new Uint8Array(bytes)], { type });
const photo = (bytes = 2000): ProcessedPhoto => ({ full: image(bytes), thumbnail: image(200, 'image/webp'), width: 1200, height: 800 });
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
  await Promise.all([db.entries.clear(), db.settings.clear(), db.photos.clear(), db.photoBlobs.clear()]);
});

afterAll(() => db.close());

describe('photographs', () => {
  it('attaches a photograph to a written entry without touching its words', async () => {
    const entry = await createEntry('2026-12-21', { content: 'The lake.', mood: 'peaceful', inkColor: 'royal-blue' });
    const record = await addPhoto('2026-12-21', photo(), 'classic-black');
    const after = await getEntryByDate('2026-12-21');
    expect(after).toMatchObject({ id: entry.id, content: 'The lake.', mood: 'peaceful', inkColor: 'royal-blue', createdAt: entry.createdAt });
    expect(after?.photos).toEqual([record.id]);
    expect(record).toMatchObject({ date: '2026-12-21', type: 'image/jpeg', width: 1200, height: 800, size: 2000 });
  });

  it('creates a photographs-only memory on an empty day, with the page ink', async () => {
    await addPhoto('2026-12-20', photo(), 'vintage-red');
    expect(await getEntryByDate('2026-12-20')).toMatchObject({ content: '', mood: null, inkColor: 'vintage-red' });
  });

  it('keeps several photographs per day, in order, and only on that day', async () => {
    const a = await addPhoto('2026-12-21', photo(), 'classic-black');
    const b = await addPhoto('2026-12-21', photo(), 'classic-black');
    const c = await addPhoto('2026-12-22', photo(), 'classic-black');
    const byDate = await listPhotosByDates(['2026-12-21', '2026-12-22', '2026-12-23']);
    expect(byDate.get('2026-12-21')?.map((p) => p.id)).toEqual([a.id, b.id]);
    expect(byDate.get('2026-12-22')?.map((p) => p.id)).toEqual([c.id]);
    expect(byDate.has('2026-12-23')).toBe(false);
    expect((await getEntryByDate('2026-12-21'))?.photos).toEqual([a.id, b.id]);
  });

  it('stores the image as a Blob apart from the thumbnail and loads it only on request', async () => {
    const record = await addPhoto('2026-12-21', photo(5000), 'classic-black');
    const listed = (await listPhotosByDates(['2026-12-21'])).get('2026-12-21')?.[0];
    expect(listed?.thumbnail).toBeInstanceOf(Blob);
    expect(listed).not.toHaveProperty('blob');
    const full = await getPhotoImage(record.id);
    expect(full).toBeInstanceOf(Blob);
    expect(full?.size).toBe(5000);
  });

  it('survives closing and reopening the database', async () => {
    const record = await addPhoto('2026-12-21', photo(), 'classic-black');
    db.close();
    await db.open();
    expect((await listPhotosByDates(['2026-12-21'])).get('2026-12-21')?.[0]?.id).toBe(record.id);
    expect((await getPhotoImage(record.id))?.size).toBe(2000);
  });

  it('removes one photograph and keeps the rest, the entry and its words', async () => {
    await createEntry('2026-12-21', { content: 'Keep me.' });
    const a = await addPhoto('2026-12-21', photo(), 'classic-black');
    const b = await addPhoto('2026-12-21', photo(), 'classic-black');
    expect(await removePhoto(a.id)).toBe(true);
    expect(await getPhotoImage(a.id)).toBeUndefined();
    const entry = await getEntryByDate('2026-12-21');
    expect(entry).toMatchObject({ content: 'Keep me.', photos: [b.id] });
    expect(await removePhoto(a.id)).toBe(false);
  });

  it('never deletes the entry when its last photograph is removed', async () => {
    const a = await addPhoto('2026-12-20', photo(), 'classic-black');
    await removePhoto(a.id);
    expect(await getEntryByDate('2026-12-20')).toMatchObject({ photos: [] });
    expect(await countEntries()).toBe(1);
  });

  it('keeps a day with photographs when its words are erased by autosave', async () => {
    await syncEntry('2026-12-21', draft('Words.'));
    const a = await addPhoto('2026-12-21', photo(), 'classic-black');
    expect(await syncEntry('2026-12-21', draft(''))).toMatchObject({ content: '', photos: [a.id] });
    expect(await getPhotoImage(a.id)).toBeInstanceOf(Blob);
  });

  it('autosave never overwrites the list of photographs', async () => {
    await syncEntry('2026-12-21', draft('First.'));
    const a = await addPhoto('2026-12-21', photo(), 'classic-black');
    await syncEntry('2026-12-21', draft('First. Second.'));
    expect((await getEntryByDate('2026-12-21'))?.photos).toEqual([a.id]);
  });

  it('limits the photographs on one day', async () => {
    for (let i = 0; i < APP_CONFIG.photos.maxPerDate; i++) await addPhoto('2026-12-21', photo(10), 'classic-black');
    await expect(addPhoto('2026-12-21', photo(10), 'classic-black')).rejects.toMatchObject({ reason: 'limit' });
    expect((await listPhotosByDates(['2026-12-21'])).get('2026-12-21')).toHaveLength(APP_CONFIG.photos.maxPerDate);
  });

  it('copes with a photograph whose full image is missing', async () => {
    const record = await addPhoto('2026-12-21', photo(), 'classic-black');
    await db.photoBlobs.delete(record.id);
    expect(await getPhotoImage(record.id)).toBeUndefined();
    expect((await listPhotosByDates(['2026-12-21'])).get('2026-12-21')).toHaveLength(1);
    expect(await removePhoto(record.id)).toBe(true);
  });
});

describe('preparing a photograph', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('accepts the common image types and refuses others with a reason', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']) {
      expect(() => checkPhotoFile({ name: 'a', type, size: 10 })).not.toThrow();
    }
    expect(() => checkPhotoFile({ name: 'scan.pdf', type: 'application/pdf', size: 10 })).toThrow(PhotoError);
    expect(() => checkPhotoFile({ name: 'IMG.HEIC', type: 'image/heic', size: 10 })).toThrow(/HEIC|heic/);
    expect(() => checkPhotoFile({ name: 'empty.jpg', type: 'image/jpeg', size: 0 })).toThrow(PhotoError);
  });

  it('refuses files above the size limit before decoding', () => {
    try {
      checkPhotoFile({ name: 'huge.jpg', type: 'image/jpeg', size: APP_CONFIG.photos.maxFileBytes + 1 });
      expect.unreachable();
    } catch (error) {
      expect(error).toMatchObject({ reason: 'too-large' });
    }
  });

  it('scales to fit, keeping the aspect ratio and never enlarging', () => {
    expect(fitWithin(6000, 4000, 2560)).toEqual({ width: 2560, height: 1707 });
    expect(fitWithin(3000, 4500, 360)).toEqual({ width: 240, height: 360 });
    expect(fitWithin(300, 200, 360)).toEqual({ width: 300, height: 200 });
  });

  it('keeps ordinary photographs as they are and re-encodes very large ones', () => {
    expect(needsReencode({ type: 'image/jpeg', size: 3_000_000 }, 2000, 1500)).toBe(false);
    expect(needsReencode({ type: 'image/jpeg', size: 3_000_000 }, 6000, 4000)).toBe(true);
    expect(needsReencode({ type: 'image/png', size: 9_000_000 }, 2000, 1500)).toBe(true);
    expect(needsReencode({ type: 'image/gif', size: 9_000_000 }, 6000, 4000)).toBe(false);
  });

  /** Stands in for the browser's decoder and canvas, recording what was drawn. */
  function stubImaging(width: number, height: number, failDecode = false) {
    const drawn: { width: number; height: number; type: string }[] = [];
    const closed = vi.fn();
    vi.stubGlobal('createImageBitmap', async () => {
      if (failDecode) throw new Error('decode failed');
      return { width, height, close: closed };
    });
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        constructor(
          readonly width: number,
          readonly height: number,
        ) {}
        getContext() {
          return { imageSmoothingQuality: 'low', drawImage: () => {} };
        }
        async convertToBlob({ type }: { type: string }) {
          drawn.push({ width: this.width, height: this.height, type });
          return new Blob([new Uint8Array(10)], { type });
        }
      },
    );
    return { drawn, closed };
  }

  it('makes a thumbnail and keeps the original for an ordinary photograph', async () => {
    const { drawn, closed } = stubImaging(1600, 1200);
    const file = new File([new Uint8Array(1000)], 'walk.jpg', { type: 'image/jpeg' });
    const result = await processPhoto(file);
    expect(result.full).toBe(file);
    expect(result.thumbnail.type).toBe('image/webp');
    expect(drawn).toEqual([{ width: 360, height: 270, type: 'image/webp' }]);
    expect(result).toMatchObject({ width: 1600, height: 1200 });
    expect(closed).toHaveBeenCalled();
  });

  it('scales a very large photograph down before storing it', async () => {
    const { drawn } = stubImaging(8000, 6000);
    const result = await processPhoto(new File([new Uint8Array(1000)], 'big.jpg', { type: 'image/jpeg' }));
    expect(drawn.at(-1)).toMatchObject({ width: 2560, height: 1920 });
    expect(result).toMatchObject({ width: 2560, height: 1920 });
    expect(result.full.size).toBe(10);
  });

  it('reports a file that cannot be decoded', async () => {
    stubImaging(0, 0, true);
    await expect(processPhoto(new File([new Uint8Array(10)], 'broken.jpg', { type: 'image/jpeg' }))).rejects.toMatchObject({
      reason: 'unreadable',
    });
  });
});

describe('special memories', () => {
  it('marks a day as special with a title, and keeps it after reopening', async () => {
    await syncEntry('2026-12-21', draft('Party.', { isSpecialMemory: true, specialTitle: '  My 30th birthday ' }));
    db.close();
    await db.open();
    expect(await getEntryByDate('2026-12-21')).toMatchObject({ isSpecialMemory: true, specialTitle: 'My 30th birthday' });
  });

  it('a special mark alone makes an entry; unmarking an otherwise blank day removes it', async () => {
    await syncEntry('2026-12-20', draft('', { isSpecialMemory: true }));
    expect(await getEntryByDate('2026-12-20')).toMatchObject({ isSpecialMemory: true, specialTitle: null });
    await syncEntry('2026-12-20', draft('', { isSpecialMemory: false, specialTitle: 'kept in the draft' }));
    expect(await getEntryByDate('2026-12-20')).toBeUndefined();
  });

  it('unmarking keeps the words and clears the stored title', async () => {
    await syncEntry('2026-12-21', draft('Words.', { isSpecialMemory: true, specialTitle: 'Graduation' }));
    await syncEntry('2026-12-21', draft('Words.', { isSpecialMemory: false, specialTitle: 'Graduation' }));
    expect(await getEntryByDate('2026-12-21')).toMatchObject({ content: 'Words.', isSpecialMemory: false, specialTitle: null });
  });

  it('rejects an over-long title', async () => {
    await expect(syncEntry('2026-12-21', draft('x', { isSpecialMemory: true, specialTitle: 'x'.repeat(61) }))).rejects.toThrow();
  });

  it("gives the almanac a month's written and special days", async () => {
    await syncEntry('2026-11-30', draft('November', { isSpecialMemory: true }));
    await syncEntry('2026-12-01', draft('Plain'));
    await syncEntry('2026-12-24', draft('', { isSpecialMemory: true, specialTitle: 'Christmas Eve' }));
    await addPhoto('2026-12-10', photo(), 'classic-black');
    expect(await listEntryMarksInRange('2026-12-01', '2026-12-31')).toEqual({
      written: ['2026-12-01', '2026-12-10', '2026-12-24'],
      special: ['2026-12-24'],
    });
  });
});

describe('preferences persist', () => {
  it('keeps atmosphere and sound settings across reopening', async () => {
    await updateSettings({
      atmosphere: 'night',
      soundEffectsEnabled: false,
      effectsVolume: 0.2,
      penSoundEnabled: true,
      ambientAudioEnabled: true,
      ambientSound: 'fireplace',
      ambientVolume: 0.7,
    });
    db.close();
    await db.open();
    expect(await getAllSettings()).toEqual({
      ...DEFAULT_SETTINGS,
      atmosphere: 'night',
      soundEffectsEnabled: false,
      effectsVolume: 0.2,
      penSoundEnabled: true,
      ambientAudioEnabled: true,
      ambientSound: 'fireplace',
      ambientVolume: 0.7,
    });
  });
});

describe('schema v2 → v3 migration', () => {
  it('keeps every entry, mood, ink, bookmark and setting, and adds the M4 fields', async () => {
    const name = 'memoirium-v2-to-v3-test';
    const v2 = new Dexie(name);
    v2.version(2).stores({ entries: 'id, &date, mood, updatedAt', settings: 'key' });
    await v2.open();
    const at = '2026-06-01T00:00:00.000Z';
    await v2.table('entries').bulkAdd([
      { id: 'a', date: '2026-06-01', content: 'June', mood: 'hopeful', inkColor: 'dark-brown', photos: [], isSpecialMemory: false, createdAt: at, updatedAt: at },
      { id: 'b', date: '2026-06-02', content: 'Party', mood: null, inkColor: 'royal-blue', photos: [], isSpecialMemory: true, createdAt: at, updatedAt: at },
    ]);
    await v2.table('settings').bulkPut([
      { key: 'lastVisitedDate', value: '2026-06-02', updatedAt: at },
      { key: 'selectedInkColor', value: 'royal-blue', updatedAt: at },
      { key: 'volume', value: 0.3, updatedAt: at },
    ]);
    v2.close();

    const v3 = new MemoiriumDatabase(name);
    await v3.open();
    expect(v3.verno).toBe(3);
    const entries = await v3.entries.orderBy('date').toArray();
    expect(entries).toEqual([
      expect.objectContaining({ id: 'a', content: 'June', mood: 'hopeful', inkColor: 'dark-brown', isSpecialMemory: false, specialTitle: null, photos: [], createdAt: at, updatedAt: at }),
      expect.objectContaining({ id: 'b', content: 'Party', isSpecialMemory: true, specialTitle: null }),
    ]);
    expect((await v3.settings.get('lastVisitedDate'))?.value).toBe('2026-06-02');
    expect((await v3.settings.get('selectedInkColor'))?.value).toBe('royal-blue');
    expect((await v3.settings.get('effectsVolume'))?.value).toBe(0.3);
    expect(await v3.table('settings').get('volume')).toBeUndefined();
    expect(await v3.photos.count()).toBe(0);
    v3.close();
    await Dexie.delete(name);
  });
});
