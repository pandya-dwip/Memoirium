import { useReducer } from 'react';
import type { DiaryDate } from '@/types/diary.types';
import { addDays, spreadStartFor } from '@/utils/date.utils';

export type TurnDirection = 'next' | 'prev';

/** A spread is identified by its left-hand date (see `spreadStartFor`). */
export interface PageTurn {
  direction: TurnDirection;
  from: DiaryDate;
  to: DiaryDate;
}

export interface PageTurnState {
  /** Left-hand date of the spread lying open. */
  spread: DiaryDate;
  /** Left-hand date of the last spread the reader may turn to (the one holding today). */
  latest: DiaryDate;
  /** The leaf in motion, if any. Only one leaf turns at a time. */
  turning: PageTurn | null;
}

export type PageTurnEvent =
  /** Turn one leaf: two days forward or back. */
  | { type: 'turn'; direction: TurnDirection }
  /** Leaf through to the spread holding `date` (date picker). Animates as a single turn. */
  | { type: 'jump'; date: DiaryDate }
  /** Lay the book open at the spread holding `date` without animating (restoring the bookmark). */
  | { type: 'place'; date: DiaryDate }
  | { type: 'turnFinished' };

const SPREAD_DAYS = 2;

function startTurn(state: PageTurnState, to: DiaryDate): PageTurnState {
  if (state.turning || to === state.spread || to > state.latest) return state;
  return { ...state, turning: { direction: to > state.spread ? 'next' : 'prev', from: state.spread, to } };
}

export function pageTurnReducer(state: PageTurnState, event: PageTurnEvent): PageTurnState {
  switch (event.type) {
    case 'turn':
      return startTurn(state, addDays(state.spread, event.direction === 'next' ? SPREAD_DAYS : -SPREAD_DAYS));
    case 'jump':
      return startTurn(state, spreadStartFor(event.date));
    case 'place': {
      const spread = spreadStartFor(event.date);
      if (state.turning || spread > state.latest) return state;
      return spread === state.spread ? state : { ...state, spread };
    }
    case 'turnFinished':
      return state.turning ? { ...state, spread: state.turning.to, turning: null } : state;
  }
}

/**
 * Which spread sits where while a leaf turns. The leaf's front is the right-hand page it was
 * lifted from (or lands as), and its back is the left-hand page. The static pages beneath show
 * whatever the leaf uncovers, so there is never a flash of the wrong content.
 */
export function resolveTurnLayout(turn: PageTurn) {
  const forward = turn.direction === 'next';
  return {
    staticLeftSpread: forward ? turn.from : turn.to,
    staticRightSpread: forward ? turn.to : turn.from,
    leafFrontSpread: forward ? turn.from : turn.to,
    leafBackSpread: forward ? turn.to : turn.from,
  };
}

/** `today` bounds forward travel: the diary does not open onto days that have not happened. */
export function initialPageTurn(today: DiaryDate, initialDate: DiaryDate = today): PageTurnState {
  const latest = spreadStartFor(today);
  const start = spreadStartFor(initialDate);
  return { spread: start > latest ? latest : start, latest, turning: null };
}

export function usePageTurn(today: DiaryDate, initialDate: DiaryDate = today) {
  return useReducer(pageTurnReducer, initialPageTurn(today, initialDate));
}
