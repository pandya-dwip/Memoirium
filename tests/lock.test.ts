import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { APP_CONFIG } from '@/app/app.config';
import { db } from '@/services/database/db';
import { createEntry, getEntryByDate } from '@/services/database/diary.repository';
import { addPhoto, listPhotosByDates } from '@/services/database/photo.repository';
import { getSetting, setSetting } from '@/services/database/settings.repository';
import {
  changePin,
  checkPin,
  constantTimeEqual,
  createLockConfig,
  disableLock,
  enableLock,
  isValidPin,
  lockoutMs,
  pendingLockout,
  verifyPin,
} from '@/services/lock/lock.service';

beforeEach(async () => {
  await db.open();
  await Promise.all([db.entries.clear(), db.settings.clear(), db.photos.clear(), db.photoBlobs.clear()]);
});
afterAll(() => db.close());

describe('PIN derivation', () => {
  it('accepts 4–8 digits only', () => {
    expect(['1234', '12345678'].every(isValidPin)).toBe(true);
    expect(['123', '123456789', '12a4', ' 1234', ''].some(isValidPin)).toBe(false);
  });

  it('never stores the PIN: only a PBKDF2 hash and a fresh random salt', async () => {
    const a = await createLockConfig('2468');
    const b = await createLockConfig('2468');
    expect(a.iterations).toBe(APP_CONFIG.lock.iterations);
    expect(a.passphraseHash).toMatch(/^[0-9a-f]{64}$/);
    expect(a.salt).toMatch(/^[0-9a-f]{32}$/);
    expect(JSON.stringify(a)).not.toContain('2468');
    expect(a.salt).not.toBe(b.salt);
    expect(a.passphraseHash).not.toBe(b.passphraseHash);
  });

  it('verifies the right PIN and rejects others', async () => {
    const config = await createLockConfig('2468', null, 1000);
    expect(await verifyPin('2468', config)).toBe(true);
    expect(await verifyPin('2469', config)).toBe(false);
    expect(await verifyPin('24680', config)).toBe(false);
    expect(await verifyPin('2468', { ...config, passphraseHash: null })).toBe(false);
  });

  it('compares in constant time', () => {
    expect(constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3]))).toBe(true);
    expect(constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4]))).toBe(false);
    expect(constantTimeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2, 0]))).toBe(false);
  });
});

describe('throttling', () => {
  it('allows five tries, then pauses for longer each time, up to a cap', () => {
    expect([0, 1, 4].map(lockoutMs)).toEqual([0, 0, 0]);
    expect(lockoutMs(5)).toBe(30_000);
    expect(lockoutMs(6)).toBe(60_000);
    expect(lockoutMs(20)).toBe(APP_CONFIG.lock.maxLockoutMs);
  });

  it('counts wrong PINs, refuses during a pause even with the right PIN, and resets on success', async () => {
    await enableLock('2468');
    let clock = Date.parse('2026-12-21T20:00:00Z');
    const now = () => clock;
    for (let i = 0; i < 4; i++) expect(await checkPin('0000', now)).toMatchObject({ ok: false, reason: 'wrong', retryInMs: 0 });
    expect(await checkPin('0000', now)).toMatchObject({ ok: false, reason: 'wrong', retryInMs: 30_000 });
    expect(await checkPin('2468', now)).toMatchObject({ ok: false, reason: 'throttled' });
    clock += 30_001;
    expect(await checkPin('2468', now)).toEqual({ ok: true });
    expect(await getSetting('lockAttempts')).toEqual({ failures: 0, lockedUntil: null });
  });

  it('keeps the count when the app is reopened', async () => {
    await enableLock('2468');
    const now = () => Date.parse('2026-12-21T20:00:00Z');
    for (let i = 0; i < 5; i++) await checkPin('1111', now);
    db.close();
    await db.open();
    expect(await getSetting('lockAttempts')).toMatchObject({ failures: 5 });
    expect(await checkPin('2468', now)).toMatchObject({ reason: 'throttled' });
    expect(await pendingLockout(now())).toBe(30_000);
    expect(await pendingLockout(now() + 30_000)).toBe(0);
  });
});

describe('enabling, changing and removing the PIN', () => {
  it('enables, persists across reopening, changes and disables without touching the diary', async () => {
    const entry = await createEntry('2026-12-21', { content: 'Private thoughts.', mood: 'loved' });
    await addPhoto('2026-12-21', { full: new Blob(['x']), thumbnail: new Blob(['y']), width: 1, height: 1 }, 'classic-black');

    await enableLock('2468', 'our street number');
    db.close();
    await db.open();
    const lock = await getSetting('lock');
    expect(lock).toMatchObject({ enabled: true, hint: 'our street number' });
    expect(await checkPin('2468')).toEqual({ ok: true });

    expect(await changePin('1111', '13579')).toMatchObject({ ok: false });
    expect(await changePin('2468', '13579')).toEqual({ ok: true });
    expect(await checkPin('2468')).toMatchObject({ ok: false });
    expect(await checkPin('13579')).toEqual({ ok: true });

    expect(await disableLock('0000')).toMatchObject({ ok: false });
    expect((await getSetting('lock')).enabled).toBe(true);
    expect(await disableLock('13579')).toEqual({ ok: true });
    expect(await getSetting('lock')).toMatchObject({ enabled: false, passphraseHash: null, salt: null });

    expect(await getEntryByDate('2026-12-21')).toMatchObject({ id: entry.id, content: 'Private thoughts.', mood: 'loved' });
    expect((await listPhotosByDates(['2026-12-21'])).get('2026-12-21')).toHaveLength(1);
  });

  it('refuses an invalid new PIN', async () => {
    await expect(enableLock('12')).rejects.toThrow();
    await setSetting('lock', await createLockConfig('2468', null, 1000));
    await expect(changePin('2468', 'abcd')).rejects.toThrow();
  });
});
