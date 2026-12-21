import { APP_CONFIG } from '@/app/app.config';
import { getSetting, setSetting, updateSettings } from '@/services/database/settings.repository';
import type { AppLockConfig, LockAttempts } from '@/types/settings.types';

/**
 * The optional PIN lock.
 *
 * What it is: an application-level lock. While it is on, MEMOIRIUM will not open the diary,
 * show pages or search until the PIN is entered.
 * What it is not: encryption. Entries and photographs remain stored unencrypted in this
 * browser's IndexedDB, readable by anyone with access to this browser profile and its developer
 * tools. Nothing here changes or deletes diary data.
 *
 * The PIN is never stored. We keep a PBKDF2-SHA-256 derivation (600,000 iterations by default)
 * with a random 16-byte salt, and compare derivations in constant time. After five wrong PINs,
 * attempts pause for 30 s, doubling with each further failure up to 15 minutes; the count is
 * saved, so reloading the page does not reset it.
 */

export const PIN_PATTERN = /^\d{4,8}$/;
export const isValidPin = (pin: string): boolean => PIN_PATTERN.test(pin);

const toHex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

async function derive(pin: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

/** Compares two byte arrays in time independent of where they differ. */
export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

/** A lock configuration for `pin`, with a fresh salt. */
export async function createLockConfig(
  pin: string,
  hint: string | null = null,
  iterations: number = APP_CONFIG.lock.iterations,
): Promise<AppLockConfig> {
  if (!isValidPin(pin)) throw new Error('A PIN is 4 to 8 digits.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(pin, salt, iterations);
  return { enabled: true, passphraseHash: toHex(hash), salt: toHex(salt), iterations, hint: hint?.trim() || null };
}

export async function verifyPin(pin: string, config: AppLockConfig): Promise<boolean> {
  if (!config.passphraseHash || !config.salt || !isValidPin(pin)) return false;
  const hash = await derive(pin, fromHex(config.salt), config.iterations);
  return constantTimeEqual(hash, fromHex(config.passphraseHash));
}

/** Pause imposed after `failures` consecutive wrong PINs. */
export function lockoutMs(failures: number): number {
  const { freeAttempts, baseLockoutMs, maxLockoutMs } = APP_CONFIG.lock;
  if (failures < freeAttempts) return 0;
  return Math.min(maxLockoutMs, baseLockoutMs * 2 ** (failures - freeAttempts));
}

export function remainingLockoutMs(attempts: LockAttempts, now: number): number {
  return attempts.lockedUntil ? Math.max(0, Date.parse(attempts.lockedUntil) - now) : 0;
}

/** How long until another PIN may be tried, as stored (so it survives reloads). */
export async function pendingLockout(now: number = Date.now()): Promise<number> {
  return remainingLockoutMs(await getSetting('lockAttempts'), now);
}

export function recordFailure(attempts: LockAttempts, now: number): LockAttempts {
  const failures = attempts.failures + 1;
  const pause = lockoutMs(failures);
  return { failures, lockedUntil: pause > 0 ? new Date(now + pause).toISOString() : null };
}

export type PinCheck = { ok: true } | { ok: false; reason: 'wrong'; retryInMs: number } | { ok: false; reason: 'throttled'; retryInMs: number };

/**
 * Checks `pin` against the stored lock, honouring and updating the throttle.
 * Used to open the diary and to confirm changing or removing the PIN.
 */
export async function checkPin(pin: string, now: () => number = Date.now): Promise<PinCheck> {
  const attempts = await getSetting('lockAttempts');
  const waiting = remainingLockoutMs(attempts, now());
  if (waiting > 0) return { ok: false, reason: 'throttled', retryInMs: waiting };
  const config = await getSetting('lock');
  if (await verifyPin(pin, config)) {
    if (attempts.failures > 0) await setSetting('lockAttempts', { failures: 0, lockedUntil: null });
    return { ok: true };
  }
  const next = recordFailure(attempts, now());
  await setSetting('lockAttempts', next);
  return { ok: false, reason: 'wrong', retryInMs: remainingLockoutMs(next, now()) };
}

/** Turns the lock on with a new PIN. Diary data is not touched. */
export async function enableLock(pin: string, hint: string | null = null): Promise<AppLockConfig> {
  const lock = await createLockConfig(pin, hint);
  await updateSettings({ lock, lockAttempts: { failures: 0, lockedUntil: null } });
  return lock;
}

/** Replaces the PIN after the current one is confirmed. */
export async function changePin(current: string, next: string, hint: string | null = null): Promise<PinCheck> {
  if (!isValidPin(next)) throw new Error('A PIN is 4 to 8 digits.');
  const check = await checkPin(current);
  if (check.ok) await setSetting('lock', await createLockConfig(next, hint));
  return check;
}

/** Turns the lock off after the current PIN is confirmed. Diary data is not touched. */
export async function disableLock(current: string): Promise<PinCheck> {
  const check = await checkPin(current);
  if (check.ok) {
    await setSetting('lock', { enabled: false, passphraseHash: null, salt: null, iterations: APP_CONFIG.lock.iterations, hint: null });
  }
  return check;
}
