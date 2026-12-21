import { INK_COLORS, SPECIAL_TITLE_MAX, type DiaryEntryInput, type InkColor } from '@/types/diary.types';
import { MOODS, type Mood } from '@/types/mood.types';
import { isValidDiaryDate } from './date.utils';

/** Raised when data handed to a repository fails validation. */
export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export const isMood = (value: unknown): value is Mood =>
  typeof value === 'string' && (MOODS as readonly string[]).includes(value);

export const isInkColor = (value: unknown): value is InkColor =>
  typeof value === 'string' && (INK_COLORS as readonly string[]).includes(value);

export function assertDiaryDate(value: string): void {
  if (!isValidDiaryDate(value)) {
    throw new ValidationError(`Date must be a real calendar date in YYYY-MM-DD form, got "${value}".`);
  }
}

/** Validates only the fields that are present, so it works for both create and partial update. */
export function assertDiaryEntryInput(input: DiaryEntryInput): void {
  if (input.content !== undefined && typeof input.content !== 'string') {
    throw new ValidationError('Content must be a string.');
  }
  if (input.mood !== undefined && input.mood !== null && !isMood(input.mood)) {
    throw new ValidationError(`Unknown mood "${String(input.mood)}".`);
  }
  if (input.inkColor !== undefined && !isInkColor(input.inkColor)) {
    throw new ValidationError(`Unknown ink colour "${String(input.inkColor)}".`);
  }
  if (input.photos !== undefined && !input.photos.every((p) => typeof p === 'string')) {
    throw new ValidationError('Photos must be an array of strings.');
  }
  if (input.isSpecialMemory !== undefined && typeof input.isSpecialMemory !== 'boolean') {
    throw new ValidationError('isSpecialMemory must be a boolean.');
  }
  if (input.specialTitle !== undefined && input.specialTitle !== null) {
    if (typeof input.specialTitle !== 'string') throw new ValidationError('specialTitle must be a string or null.');
    if (input.specialTitle.length > SPECIAL_TITLE_MAX) {
      throw new ValidationError(`specialTitle must be at most ${SPECIAL_TITLE_MAX} characters.`);
    }
  }
}
