import { describe, expect, it } from 'vitest';
import { bookReducer, type BookEvent, type BookPhase } from '@/hooks/useBookState';
import { initialPageTurn, pageTurnReducer, resolveTurnLayout, type PageTurnState } from '@/hooks/usePageTurn';
import { dayNumber, dayOfYear, daysBetween, monthBounds, monthGrid, spreadDates, spreadStartFor } from '@/utils/date.utils';
import { formatDiaryDateParts, formatMonthTitle } from '@/utils/formatting.utils';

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

describe('page turning (date spreads)', () => {
  // Spreads start on even day numbers: …, 19|20 Dec, 21|22 Dec. Today is the 21st.
  const base: PageTurnState = { spread: '2026-12-19', latest: '2026-12-21', turning: null };

  it('turns two days at a time and lands on the target spread', () => {
    const turning = pageTurnReducer(base, { type: 'turn', direction: 'next' });
    expect(turning.turning).toEqual({ direction: 'next', from: '2026-12-19', to: '2026-12-21' });
    expect(turning.spread).toBe('2026-12-19');
    const landed = pageTurnReducer(turning, { type: 'turnFinished' });
    expect(landed).toEqual({ spread: '2026-12-21', latest: '2026-12-21', turning: null });

    const back = pageTurnReducer(base, { type: 'turn', direction: 'prev' });
    expect(back.turning).toEqual({ direction: 'prev', from: '2026-12-19', to: '2026-12-17' });
  });

  it('crosses month and year boundaries one day pair at a time', () => {
    let state: PageTurnState = { spread: '2026-01-01', latest: '2026-12-21', turning: null };
    state = pageTurnReducer(pageTurnReducer(state, { type: 'turn', direction: 'prev' }), { type: 'turnFinished' });
    expect(state.spread).toBe('2025-12-30');
    state = pageTurnReducer(pageTurnReducer(state, { type: 'turn', direction: 'next' }), { type: 'turnFinished' });
    expect(state.spread).toBe('2026-01-01');
  });

  it('ignores a second turn while a leaf is in motion', () => {
    const turning = pageTurnReducer(base, { type: 'turn', direction: 'next' });
    expect(pageTurnReducer(turning, { type: 'turn', direction: 'next' })).toBe(turning);
    expect(pageTurnReducer(turning, { type: 'turn', direction: 'prev' })).toBe(turning);
    expect(pageTurnReducer(turning, { type: 'jump', date: '2026-01-05' })).toBe(turning);
    expect(pageTurnReducer(turning, { type: 'place', date: '2026-01-05' })).toBe(turning);
  });

  it('does not turn past the spread holding today', () => {
    const atToday = { ...base, spread: '2026-12-21' };
    expect(pageTurnReducer(atToday, { type: 'turn', direction: 'next' })).toBe(atToday);
    expect(pageTurnReducer(atToday, { type: 'jump', date: '2026-12-25' })).toBe(atToday);
    expect(pageTurnReducer(atToday, { type: 'place', date: '2027-01-01' })).toBe(atToday);
  });

  it('jumps to the spread holding any chosen date, in the right direction', () => {
    expect(pageTurnReducer(base, { type: 'jump', date: '2026-03-29' }).turning).toEqual({
      direction: 'prev',
      from: '2026-12-19',
      to: '2026-03-28',
    });
    expect(pageTurnReducer(base, { type: 'jump', date: '2026-12-22' }).turning).toEqual({
      direction: 'next',
      from: '2026-12-19',
      to: '2026-12-21',
    });
    // A date already open: nothing to turn.
    expect(pageTurnReducer(base, { type: 'jump', date: '2026-12-20' })).toBe(base);
  });

  it('places the book at a date without a turn (restoring the bookmark)', () => {
    expect(pageTurnReducer(base, { type: 'place', date: '2026-02-03' })).toEqual({ ...base, spread: '2026-02-02' });
    expect(pageTurnReducer(base, { type: 'place', date: '2026-12-20' })).toBe(base);
  });

  it('ignores a stray finish event', () => {
    expect(pageTurnReducer(base, { type: 'turnFinished' })).toBe(base);
  });

  it('puts the right spreads under and on the leaf for each direction', () => {
    // Forward 19→21: the leaf lifts 20 Dec (front) and carries 21 Dec (back); 22 Dec is revealed.
    expect(resolveTurnLayout({ direction: 'next', from: '2026-12-19', to: '2026-12-21' })).toEqual({
      staticLeftSpread: '2026-12-19',
      staticRightSpread: '2026-12-21',
      leafFrontSpread: '2026-12-19',
      leafBackSpread: '2026-12-21',
    });
    // Back 21→19: the leaf lifts 21 Dec (back) and lands showing 20 Dec (front); 19 Dec is revealed.
    expect(resolveTurnLayout({ direction: 'prev', from: '2026-12-21', to: '2026-12-19' })).toEqual({
      staticLeftSpread: '2026-12-19',
      staticRightSpread: '2026-12-21',
      leafFrontSpread: '2026-12-19',
      leafBackSpread: '2026-12-21',
    });
  });
});

describe('spreads by date', () => {
  it('keeps every date on the same side of the book', () => {
    expect(spreadStartFor('2026-12-21')).toBe('2026-12-21');
    expect(spreadStartFor('2026-12-22')).toBe('2026-12-21');
    expect(spreadDates('2026-12-21')).toEqual(['2026-12-21', '2026-12-22']);
    expect(spreadDates(spreadStartFor('2025-12-31'))).toEqual(['2025-12-30', '2025-12-31']);
  });

  it('pairs consecutive days across a daylight-saving change', () => {
    // Europe moves its clocks on 29 March 2026; the 23-hour day must not shift the pairing.
    expect(spreadDates(spreadStartFor('2026-03-29'))).toEqual(['2026-03-28', '2026-03-29']);
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(dayNumber('2024-02-29') % 2).toBe(0);
  });

  it('caps a far-future start at the spread holding today', () => {
    expect(initialPageTurn('2026-12-22', '2030-01-01').spread).toBe('2026-12-21');
    expect(initialPageTurn('2026-12-22', '2026-02-03').spread).toBe('2026-02-02');
  });
});

describe('calendar helpers', () => {
  it('lays out a month in six Monday-first weeks', () => {
    const grid = monthGrid(2026, 12); // 1 Dec 2026 is a Tuesday
    expect(grid).toHaveLength(42);
    expect(grid[0]).toBeNull();
    expect(grid[1]).toBe('2026-12-01');
    expect(grid[31]).toBe('2026-12-31');
    expect(grid[32]).toBeNull();
    expect(monthGrid(2026, 2).filter(Boolean)).toHaveLength(28);
  });

  it('numbers the days of the year, leap years included', () => {
    expect(dayOfYear('2026-01-01')).toBe(1);
    expect(dayOfYear('2026-12-21')).toBe(355);
    expect(dayOfYear('2024-12-31')).toBe(366);
  });

  it('gives month bounds and titles', () => {
    expect(monthBounds(2024, 2)).toEqual({ first: '2024-02-01', last: '2024-02-29' });
    expect(formatMonthTitle(2026, 12)).toBe('December 2026');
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
