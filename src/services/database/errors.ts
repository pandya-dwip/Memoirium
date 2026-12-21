import type { DiaryDate } from '@/types/diary.types';

export class DuplicateEntryError extends Error {
  constructor(readonly date: DiaryDate) {
    super(`A diary entry already exists for ${date}.`);
    this.name = 'DuplicateEntryError';
  }
}

export class EntryNotFoundError extends Error {
  constructor(readonly date: DiaryDate) {
    super(`No diary entry exists for ${date}.`);
    this.name = 'EntryNotFoundError';
  }
}

/** Dexie reports unique-index violations as a ConstraintError, sometimes wrapped in a bulk/abort error. */
export function isConstraintError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error.name === 'ConstraintError') return true;
  const inner = (error as Error & { inner?: unknown }).inner;
  return inner instanceof Error && inner.name === 'ConstraintError';
}
