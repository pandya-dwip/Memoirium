import type { DiaryDate, EntryDraft } from '@/types/diary.types';

/**
 * - `idle`: nothing written yet this session
 * - `pending`: changed, waiting for a quiet moment
 * - `saving`: being written
 * - `saved`: everything up to the latest change is stored
 * - `error`: the last write failed; the draft is kept and will be retried
 */
export type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

export interface AutosaverOptions {
  /** Quiet time after the last change before writing. */
  delayMs: number;
  /** Persists the whole draft for a date. May reject; the autosaver never does. */
  save: (date: DiaryDate, draft: EntryDraft) => Promise<unknown>;
  onStatus?: (date: DiaryDate, status: SaveStatus, error?: unknown) => void;
}

interface Slot {
  draft: EntryDraft;
  /** Incremented on every change. */
  version: number;
  /** The version last written successfully. */
  savedVersion: number;
  status: SaveStatus;
  timer: ReturnType<typeof setTimeout> | null;
  /** Writes for one date run strictly one after another on this chain. */
  chain: Promise<void>;
}

/**
 * Debounced, ordered autosaving of diary drafts, one slot per date.
 *
 * Guarantees:
 * - Writes for a date never overlap and run in order. Each write takes the *latest* draft at
 *   the moment it starts, so an older draft can never be written after a newer one, and writes
 *   queued behind a running one collapse into a single write.
 * - A failed write leaves the slot dirty with its draft intact; `flush` (retry) or the next
 *   change writes it again. Nothing typed is discarded.
 * - Dates are independent: saving one page never waits for another.
 *
 * No React here, so it can be tested with plain timers and a fake store.
 */
export class EntryAutosaver {
  private readonly slots = new Map<DiaryDate, Slot>();

  constructor(private readonly options: AutosaverOptions) {}

  /** Records a new draft for `date` and (re)starts its quiet-period timer. */
  update(date: DiaryDate, draft: EntryDraft): void {
    const slot = this.slots.get(date) ?? this.createSlot(date, draft);
    slot.draft = draft;
    slot.version += 1;
    this.setStatus(date, slot, 'pending');
    if (slot.timer) clearTimeout(slot.timer);
    slot.timer = setTimeout(() => {
      slot.timer = null;
      void this.flush(date);
    }, this.options.delayMs);
  }

  /**
   * Writes `date` now (skipping the quiet period) and resolves once everything changed so far
   * is stored, or the write has failed. Resolves true if the date is fully saved.
   * Also used to retry after an error.
   */
  async flush(date: DiaryDate): Promise<boolean> {
    const slot = this.slots.get(date);
    if (!slot) return true;
    if (slot.timer) {
      clearTimeout(slot.timer);
      slot.timer = null;
    }
    slot.chain = slot.chain.then(() => this.write(date, slot));
    await slot.chain;
    return slot.savedVersion === slot.version;
  }

  /** Flushes every date with unsaved changes. Resolves true if all are saved. */
  async flushAll(): Promise<boolean> {
    const results = await Promise.all([...this.slots.keys()].map((date) => this.flush(date)));
    return results.every(Boolean);
  }

  /** True if any date has changes not yet stored (waiting, writing, or failed). */
  hasUnsaved(): boolean {
    return [...this.slots.values()].some((slot) => slot.version !== slot.savedVersion);
  }

  statusOf(date: DiaryDate): SaveStatus {
    return this.slots.get(date)?.status ?? 'idle';
  }

  /** Stops timers. Call `flushAll` first if pending changes matter. */
  dispose(): void {
    for (const slot of this.slots.values()) {
      if (slot.timer) clearTimeout(slot.timer);
      slot.timer = null;
    }
  }

  private createSlot(date: DiaryDate, draft: EntryDraft): Slot {
    const slot: Slot = { draft, version: 0, savedVersion: 0, status: 'idle', timer: null, chain: Promise.resolve() };
    this.slots.set(date, slot);
    return slot;
  }

  private async write(date: DiaryDate, slot: Slot): Promise<void> {
    if (slot.version === slot.savedVersion) return; // already stored (writes queued behind collapse here)
    const version = slot.version;
    const draft = slot.draft;
    this.setStatus(date, slot, 'saving');
    try {
      await this.options.save(date, draft);
      slot.savedVersion = version;
      // A newer change may have arrived while writing: its own timer will save it.
      this.setStatus(date, slot, slot.version === version ? 'saved' : 'pending');
    } catch (error) {
      this.setStatus(date, slot, 'error', error);
    }
  }

  private setStatus(date: DiaryDate, slot: Slot, status: SaveStatus, error?: unknown): void {
    if (slot.status === status && status !== 'error') return;
    slot.status = status;
    this.options.onStatus?.(date, status, error);
  }
}
