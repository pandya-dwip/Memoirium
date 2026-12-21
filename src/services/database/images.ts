import type { StoredBytes, StoredImage } from '@/types/diary.types';
import { db } from './db';

/**
 * How images are kept in IndexedDB.
 *
 * Normally as `Blob`s. Some WebKit builds (and Safari in some modes) refuse to store Blobs in
 * IndexedDB ("Error preparing Blob/File data to be stored in object store"). There, the same
 * bytes are stored as an ArrayBuffer with their MIME type instead. Which form a browser supports
 * is probed once; readers accept either form through `asBlob`, so a diary moved between the two
 * (by a backup) reads the same.
 */

const isStoredBytes = (value: unknown): value is StoredBytes =>
  typeof value === 'object' && value !== null && (value as StoredBytes).bytes instanceof ArrayBuffer && typeof (value as StoredBytes).type === 'string';

/** The image as a Blob, whichever form it was stored in; undefined if it is missing or unreadable. */
export function asBlob(value: unknown): Blob | undefined {
  if (value instanceof Blob) return value;
  if (isStoredBytes(value)) return new Blob([value.bytes], { type: value.type });
  return undefined;
}

let probe: Promise<boolean> | null = null;
const PROBE_KEY = '__blob-storage-probe';

/** Whether this browser can store Blobs in IndexedDB (probed once, by writing and removing a tiny one). */
export function canStoreBlobs(): Promise<boolean> {
  probe ??= (async () => {
    try {
      await db.transaction('rw', db.settings, async () => {
        await db.table('settings').put({ key: PROBE_KEY, value: new Blob(['probe'], { type: 'text/plain' }), updatedAt: '' });
        await db.table('settings').delete(PROBE_KEY);
      });
      return true;
    } catch (error) {
      if (import.meta.env.DEV) console.info('[memoirium] Images will be stored as bytes: this browser cannot store Blobs in IndexedDB.', error);
      return false;
    }
  })();
  return probe;
}

/** The form to write an image in, for this browser. Call before opening the write transaction. */
export async function toStorable(blob: Blob): Promise<StoredImage> {
  return (await canStoreBlobs()) ? blob : { bytes: await blob.arrayBuffer(), type: blob.type };
}

/** Tests only: force a storage form (null to probe again). */
export function setBlobStorageForTesting(supported: boolean | null): void {
  probe = supported === null ? null : Promise.resolve(supported);
}
