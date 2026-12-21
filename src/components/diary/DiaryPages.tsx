import { memo } from 'react';
import { motion, useTransform, type MotionValue } from 'framer-motion';
import type { TurnDirection } from '@/hooks/usePageTurn';
import type { PageState } from '@/hooks/useDiary';
import type { DiaryDate } from '@/types/diary.types';
import { DiaryPage, type PageActions } from './DiaryPage';

interface DiaryPagesProps {
  leftDate: DiaryDate;
  rightDate: DiaryDate;
  leftPage: PageState | undefined;
  rightPage: PageState | undefined;
  /** Present while the spread lies open and still: the pages can be written on. */
  actions?: PageActions;
  /** The flat left page is shown once the cover has landed (it carries its own copy until then). */
  showLeftPage: boolean;
  openProgress: MotionValue<number>;
  canTurnNext: boolean;
  canTurnPrev: boolean;
  onTurn: (direction: TurnDirection) => void;
}

/**
 * The body of the book that does not move as a whole: its shadows on the desk, the back board,
 * the spine with its headbands, the page edges, and the two pages of the open spread.
 */
export const DiaryPages = memo(function DiaryPages({
  leftDate,
  rightDate,
  leftPage,
  rightPage,
  actions,
  showLeftPage,
  openProgress,
  canTurnNext,
  canTurnPrev,
  onTurn,
}: DiaryPagesProps) {
  const leftShadowOpacity = useTransform(openProgress, [0.55, 1], [0, 1]);
  const closedEdgeOpacity = useTransform(openProgress, [0, 0.12], [1, 0]);
  // The fold shadow only belongs to the open spread.
  const gutterOpacity = useTransform(openProgress, [0.85, 1], [0, 1]);
  // The lifting cover first darkens the pages, then lets the light in as it passes upright.
  const castShadowOpacity = useTransform(openProgress, [0, 0.06, 0.45, 0.75], [0, 0.85, 0.3, 0]);

  return (
    <>
      <div className="book-shadow book-shadow--right" aria-hidden />
      <motion.div className="book-shadow book-shadow--left" style={{ opacity: leftShadowOpacity }} aria-hidden />
      <div className="book-board leather" aria-hidden />
      <div className="book-spine" aria-hidden />
      <motion.div className="book-block-edge" style={{ opacity: closedEdgeOpacity }} aria-hidden />

      {/* The left page comes first in the document, so keyboard and screen-reader order follow the
          reading order; which page lies on top is set by z-index, not by order. */}
      <div className={`page-block page-block--left${showLeftPage ? '' : ' page-block--hidden'}`} aria-hidden={!showLeftPage}>
        <DiaryPage date={leftDate} page={leftPage} actions={showLeftPage ? actions : undefined} side="left">
          {canTurnPrev && (
            <button
              type="button"
              className="turn-corner turn-corner--prev"
              aria-label="Turn to the previous page"
              title="Turn back a page"
              onClick={() => onTurn('prev')}
            />
          )}
        </DiaryPage>
      </div>
      <div className="page-block page-block--right">
        <DiaryPage date={rightDate} page={rightPage} actions={actions} side="right">
          {canTurnNext && (
            <button
              type="button"
              className="turn-corner turn-corner--next"
              aria-label="Turn to the next page"
              title="Turn the page"
              onClick={() => onTurn('next')}
            />
          )}
        </DiaryPage>
      </div>
      <motion.div className="cover-cast-shadow" style={{ opacity: castShadowOpacity }} aria-hidden />

      <motion.div className="book-gutter" style={{ opacity: gutterOpacity }} aria-hidden />
    </>
  );
});
