import { describe, expect, it } from 'vitest';
import { bookReducer, type BookEvent, type BookPhase } from '@/hooks/useBookState';
import { pageTurnReducer, resolveTurnLayout, type PageTurnState } from '@/hooks/usePageTurn';
import { buildSampleSpreads, SAMPLE_INITIAL_SPREAD } from '@/components/diary/sample-pages';
import { formatDiaryDateParts } from '@/utils/formatting.utils';

const run = (start: BookPhase, events: BookEvent['type'][]): BookPhase =>
  events.reduce<BookPhase>((phase, type) => bookReducer(phase, { type } as BookEvent), start);

describe('book state machine', () => {
  it('goes through the full open and close cycle in order', () => {
    expect(run('closed', ['unlock'])).toBe('unlocking');
    expect(run('closed', ['unlock', 'claspReleased'])).toBe('opening');
    expect(run('closed', ['unlock', 'claspReleased', 'coverOpened'])).toBe('open');
    expect(run('open', ['close'])).toBe('closing');
    expect(run('open', ['close', 'coverClosed'])).toBe('locking');
    expect(run('open', ['close', 'coverClosed', 'claspFastened'])).toBe('closed');
  });

  it('ignores interaction while animating', () => {
    expect(bookReducer('unlocking', { type: 'unlock' })).toBe('unlocking');
    expect(bookReducer('unlocking', { type: 'close' })).toBe('unlocking');
    expect(bookReducer('opening', { type: 'close' })).toBe('opening');
    expect(bookReducer('closing', { type: 'unlock' })).toBe('closing');
    expect(bookReducer('locking', { type: 'unlock' })).toBe('locking');
  });

  it('ignores completion events that arrive in the wrong phase', () => {
    // e.g. a stale animation callback after the phase has already moved on
    expect(bookReducer('closed', { type: 'coverOpened' })).toBe('closed');
    expect(bookReducer('open', { type: 'claspReleased' })).toBe('open');
    expect(bookReducer('closing', { type: 'coverOpened' })).toBe('closing');
    expect(bookReducer('opening', { type: 'coverClosed' })).toBe('opening');
  });

  it('cannot close a closed book or unlock an open one', () => {
    expect(bookReducer('closed', { type: 'close' })).toBe('closed');
    expect(bookReducer('open', { type: 'unlock' })).toBe('open');
  });
});

describe('page turning', () => {
  const base: PageTurnState = { spread: 2, spreadCount: 6, turning: null };

  it('turns one spread at a time and lands on the target', () => {
    const turning = pageTurnReducer(base, { type: 'turn', direction: 'next' });
    expect(turning.turning).toEqual({ direction: 'next', from: 2, to: 3 });
    expect(turning.spread).toBe(2);
    const landed = pageTurnReducer(turning, { type: 'turnFinished' });
    expect(landed).toEqual({ spread: 3, spreadCount: 6, turning: null });
  });

  it('ignores a second turn while a leaf is in motion', () => {
    const turning = pageTurnReducer(base, { type: 'turn', direction: 'next' });
    expect(pageTurnReducer(turning, { type: 'turn', direction: 'next' })).toBe(turning);
    expect(pageTurnReducer(turning, { type: 'turn', direction: 'prev' })).toBe(turning);
  });

  it('stops at the first and last spreads', () => {
    expect(pageTurnReducer({ ...base, spread: 0 }, { type: 'turn', direction: 'prev' }).turning).toBeNull();
    expect(pageTurnReducer({ ...base, spread: 5 }, { type: 'turn', direction: 'next' }).turning).toBeNull();
  });

  it('ignores a stray finish event', () => {
    expect(pageTurnReducer(base, { type: 'turnFinished' })).toBe(base);
  });

  it('puts the right pages under and on the leaf for each direction', () => {
    // Forward 2→3: the leaf lifts page 2.right (front) and carries 3.left (back); 3.right is revealed.
    expect(resolveTurnLayout({ direction: 'next', from: 2, to: 3 })).toEqual({
      staticLeftSpread: 2,
      staticRightSpread: 3,
      leafFrontSpread: 2,
      leafBackSpread: 3,
    });
    // Back 3→2: the leaf lifts 3.left (back) and lands showing 2.right (front); 2.left is revealed.
    expect(resolveTurnLayout({ direction: 'prev', from: 3, to: 2 })).toEqual({
      staticLeftSpread: 2,
      staticRightSpread: 3,
      leafFrontSpread: 2,
      leafBackSpread: 3,
    });
  });
});

describe('sample pages (M2 demo content)', () => {
  it('builds consecutive dated pages in two-page spreads, opening on today', () => {
    const spreads = buildSampleSpreads('2026-12-21');
    expect(spreads).toHaveLength(6);
    expect(spreads[0]?.left).toMatchObject({ pageNumber: 1, date: '2026-12-16' });
    expect(spreads[SAMPLE_INITIAL_SPREAD]?.right).toMatchObject({ pageNumber: 6, date: '2026-12-21' });
    expect(spreads[5]?.right).toMatchObject({ pageNumber: 12, date: '2026-12-27' });
  });
});

describe('page header date', () => {
  it('splits a date into weekday, day of month and year', () => {
    expect(formatDiaryDateParts('2026-12-21')).toEqual({
      weekday: 'Monday',
      dayOfMonth: 'the 21st of December',
      year: '2026',
    });
  });
});
