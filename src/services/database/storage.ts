/**
 * The browser's storage for this site: how much is used, and whether the browser has agreed to
 * keep it (persistent storage) rather than clear it when space runs low. MEMOIRIUM never deletes
 * memories to make room; it only reports.
 */

export interface StorageStatus {
  /** Bytes used by this site, if the browser says. */
  usage: number | null;
  /** Bytes this site may use, if the browser says. */
  quota: number | null;
  /** True if the browser has agreed not to clear the storage on its own. Null if unknown. */
  persisted: boolean | null;
}

export async function storageStatus(): Promise<StorageStatus> {
  const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  const [estimate, persisted] = await Promise.all([
    storage?.estimate ? storage.estimate().catch(() => null) : null,
    storage?.persisted ? storage.persisted().catch(() => null) : null,
  ]);
  return { usage: estimate?.usage ?? null, quota: estimate?.quota ?? null, persisted };
}

/** Asks the browser to keep this site's storage. Some browsers decide silently, some ask the reader. */
export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

/** True for "out of space" errors from IndexedDB, also when Dexie wraps them. */
export function isQuotaError(error: unknown): boolean {
  if (!(error instanceof Error) && !(error instanceof DOMException)) return false;
  if (error.name === 'QuotaExceededError') return true;
  const inner = (error as { inner?: unknown }).inner;
  return inner instanceof Error || inner instanceof DOMException ? inner.name === 'QuotaExceededError' : false;
}
