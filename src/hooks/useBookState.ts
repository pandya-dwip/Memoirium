import { useReducer } from 'react';

/**
 * The physical state of the diary.
 *
 *   closed ──unlock──▶ unlocking ──claspReleased──▶ opening ──coverOpened──▶ open
 *     ▲                                                                       │
 *     └──claspFastened── locking ◀──coverClosed── closing ◀──────close────────┘
 *
 * Only these transitions are legal. Any other event is ignored, so a click or key press during
 * an animation can never put the book into an inconsistent state.
 */
export type BookPhase = 'closed' | 'unlocking' | 'opening' | 'open' | 'closing' | 'locking';

export type BookEvent =
  | { type: 'unlock' }
  | { type: 'claspReleased' }
  | { type: 'coverOpened' }
  | { type: 'close' }
  | { type: 'coverClosed' }
  | { type: 'claspFastened' };

const TRANSITIONS: Record<BookPhase, Partial<Record<BookEvent['type'], BookPhase>>> = {
  closed: { unlock: 'unlocking' },
  unlocking: { claspReleased: 'opening' },
  opening: { coverOpened: 'open' },
  open: { close: 'closing' },
  closing: { coverClosed: 'locking' },
  locking: { claspFastened: 'closed' },
};

export function bookReducer(phase: BookPhase, event: BookEvent): BookPhase {
  return TRANSITIONS[phase][event.type] ?? phase;
}

export function useBookState(initial: BookPhase = 'closed') {
  return useReducer(bookReducer, initial);
}
