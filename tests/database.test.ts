import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '@/app/app.config';
import { db } from '@/services/database/db';
import {
  countEntries,
  createEntry,
  deleteEntry,
  getEntryByDate,
  listEntriesInRange,
  listEntryDates,
  saveEntry,
  updateEntry,
} from '@/services/database/diary.repository';
import { DuplicateEntryError, EntryNotFoundError } from '@/services/database/errors';
import {
  getAllSettings,
  getSetting,
  resetSettings,
  setSetting,
  updateSettings,
} from '@/services/database/settings.repository';
import { initializeDatabase } from '@/services/database/startup';
import { ValidationError } from '@/utils/validation.utils';
import type { Mood } from '@/types/mood.types';

beforeEach(async () => {
  await db.open();
  await Promise.all([db.entries.clear(), db.settings.clear()]);
});

afterAll(() => db.close());

describe('database initialization', () => {
  it('opens the IndexedDB database with the expected schema', async () => {
    const report = await initializeDatabase();
    expect(report.databaseName).toBe('memoirium');
    expect(report.schemaVersion).toBe(3);
    expect(report.entryCount).toBe(0);
    expect(report.settings).toEqual(DEFAULT_SETTINGS);

    const entrySchema = db.entries.schema;
    expect(entrySchema.primKey.name).toBe('id');
    const dateIndex = entrySchema.indexes.find((i) => i.name === 'date');
    expect(dateIndex?.unique).toBe(true);
  });
});

describe('diary repository', () => {
  it('creates an entry with defaults and retrieves it by date', async () => {
    const created = await createEntry('2026-12-21', { content: 'The first page.', mood: 'nostalgic' });
    expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(created).toMatchObject({
      date: '2026-12-21',
      content: 'The first page.',
      mood: 'nostalgic',
      inkColor: 'classic-black',
      photos: [],
      isSpecialMemory: false,
    });
    expect(created.createdAt).toBe(created.updatedAt);

    const fetched = await getEntryByDate('2026-12-21');
    expect(fetched).toEqual(created);
    expect(await getEntryByDate('2026-12-22')).toBeUndefined();
  });

  it('rejects a second entry for the same date', async () => {
    await createEntry('2026-12-21', { content: 'Original' });
    await expect(createEntry('2026-12-21', { content: 'Impostor' })).rejects.toBeInstanceOf(
      DuplicateEntryError,
    );
    expect(await countEntries()).toBe(1);
    expect((await getEntryByDate('2026-12-21'))?.content).toBe('Original');
  });

  it('enforces date uniqueness at the IndexedDB level, not just in the repository', async () => {
    await createEntry('2026-12-21');
    const raw = { ...(await getEntryByDate('2026-12-21'))!, id: crypto.randomUUID() };
    await expect(db.entries.add(raw)).rejects.toMatchObject({ name: 'ConstraintError' });
    expect(await countEntries()).toBe(1);
  });

  it('saveEntry upserts: repeated saves for one date never create duplicates', async () => {
    const first = await saveEntry('2026-12-21', { content: 'Draft' });
    const second = await saveEntry('2026-12-21', { content: 'Draft, revised', isSpecialMemory: true });
    await Promise.all([
      saveEntry('2026-12-21', { content: 'a' }),
      saveEntry('2026-12-21', { content: 'b' }),
    ]);
    expect(second.id).toBe(first.id);
    expect(second.createdAt).toBe(first.createdAt);
    expect(second.isSpecialMemory).toBe(true);
    expect(await countEntries()).toBe(1);
  });

  it('updates an existing entry and bumps updatedAt', async () => {
    const created = await createEntry('2026-12-21', { content: 'Before' });
    await new Promise((r) => setTimeout(r, 5));
    const updated = await updateEntry('2026-12-21', { content: 'After', inkColor: 'vintage-red', mood: null });
    expect(updated.id).toBe(created.id);
    expect(updated.content).toBe('After');
    expect(updated.inkColor).toBe('vintage-red');
    expect(updated.createdAt).toBe(created.createdAt);
    expect(updated.updatedAt > created.updatedAt).toBe(true);
    expect(await getEntryByDate('2026-12-21')).toEqual(updated);
  });

  it('fails to update a date that has no entry', async () => {
    await expect(updateEntry('2026-01-01', { content: 'x' })).rejects.toBeInstanceOf(EntryNotFoundError);
  });

  it('deletes an entry', async () => {
    await createEntry('2026-12-21');
    expect(await deleteEntry('2026-12-21')).toBe(true);
    expect(await getEntryByDate('2026-12-21')).toBeUndefined();
    expect(await deleteEntry('2026-12-21')).toBe(false);
    // The date is free again after deletion.
    await expect(createEntry('2026-12-21')).resolves.toBeDefined();
  });

  it('lists entries by date range in chronological order', async () => {
    for (const date of ['2026-12-25', '2026-11-30', '2026-12-01', '2027-01-01']) {
      await createEntry(date);
    }
    expect(await listEntryDates()).toEqual(['2026-11-30', '2026-12-01', '2026-12-25', '2027-01-01']);
    const december = await listEntriesInRange('2026-12-01', '2026-12-31');
    expect(december.map((e) => e.date)).toEqual(['2026-12-01', '2026-12-25']);
  });

  it('validates dates and fields before writing', async () => {
    await expect(createEntry('2026-2-1')).rejects.toBeInstanceOf(ValidationError);
    await expect(createEntry('2026-02-30')).rejects.toBeInstanceOf(ValidationError);
    await expect(createEntry('2026-12-21', { mood: 'ecstatic' as Mood })).rejects.toBeInstanceOf(
      ValidationError,
    );
    expect(await countEntries()).toBe(0);
  });
});

describe('settings repository', () => {
  it('returns defaults when nothing is stored', async () => {
    expect(await getSetting('soundEffectsEnabled')).toBe(true);
    expect(await getAllSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('persists and retrieves individual settings', async () => {
    await setSetting('lastVisitedDate', '2026-12-21');
    await setSetting('soundEffectsEnabled', false);
    expect(await getSetting('lastVisitedDate')).toBe('2026-12-21');
    expect(await getSetting('soundEffectsEnabled')).toBe(false);
    expect(await db.settings.count()).toBe(2);
  });

  it('updates several settings at once, including nested lock config', async () => {
    const lock = { enabled: true, passphraseHash: 'abc123', salt: 'f00d', iterations: 1000, hint: 'the old oak' };
    const all = await updateSettings({ ambientAudioEnabled: true, selectedInkColor: 'dark-brown', lock });
    expect(all).toEqual({ ...DEFAULT_SETTINGS, ambientAudioEnabled: true, selectedInkColor: 'dark-brown', lock });
  });

  it('survives closing and reopening the database', async () => {
    await setSetting('selectedInkColor', 'royal-blue');
    await createEntry('2026-12-21', { content: 'Still here?' });
    db.close();
    await db.open();
    expect(await getSetting('selectedInkColor')).toBe('royal-blue');
    expect((await getEntryByDate('2026-12-21'))?.content).toBe('Still here?');
  });

  it('resets to defaults', async () => {
    await setSetting('effectsVolume', 0.1);
    await resetSettings();
    expect(await getSetting('effectsVolume')).toBe(DEFAULT_SETTINGS.effectsVolume);
  });
});
