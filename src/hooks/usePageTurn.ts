import { useReducer } from 'react';

export type TurnDirection = 'next' | 'prev';

export interface PageTurn {
  direction: TurnDirection;
  from: number;
  to: number;
}

export interface PageTurnState {
  /** Index of the spread currently lying open. */
  spread: number;
  spreadCount: number;
  /** The leaf in motion, if any. Only one leaf turns at a time. */
  turning: PageTurn | null;
}

export type PageTurnEvent = { type: 'turn'; direction: TurnDirection } | { type: 'turnFinished' };

export function pageTurnReducer(state: PageTurnState, event: PageTurnEvent): PageTurnState {
  switch (event.type) {
    case 'turn': {
      if (state.turning) return state;
      const to = state.spread + (event.direction === 'next' ? 1 : -1);
      if (to < 0 || to >= state.spreadCount) return state;
      return { ...state, turning: { direction: event.direction, from: state.spread, to } };
    }
    case 'turnFinished':
      return state.turning ? { ...state, spread: state.turning.to, turning: null } : state;
  }
}

/**
 * Which page sits where while a leaf turns. The leaf's front is the right-hand page it was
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

export function usePageTurn(spreadCount: number, initialSpread = 0) {
  return useReducer(pageTurnReducer, {
    spread: Math.min(Math.max(initialSpread, 0), Math.max(spreadCount - 1, 0)),
    spreadCount,
    turning: null,
  });
}
