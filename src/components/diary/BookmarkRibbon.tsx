import { memo } from 'react';
import { motion, useAnimate, useReducedMotion } from 'framer-motion';

/**
 * Where the ribbon lies relative to the open spread:
 * - `closed`: book shut, only the tail shows beneath the boards
 * - `here`: laid across the open spread, the bookmarked page
 * - `before` / `after`: tucked between earlier / later leaves; only its ends show
 */
export type RibbonPlacement = 'closed' | 'here' | 'before' | 'after';

interface BookmarkRibbonProps {
  placement: RibbonPlacement;
  /** Called when the reader tugs the ribbon. In M2 this marks the current spread; M3 persists it. */
  onPull: () => void;
}

/** Offset of the ribbon when tucked under the left-hand leaves (mirrored about the gutter). */
const TUCKED_LEFT_X = '-1.7em';

/**
 * A silk ribbon sewn into the head of the spine. It lies across the bookmarked spread, or
 * disappears between the leaves with just its forked tail showing below the book.
 */
export const BookmarkRibbon = memo(function BookmarkRibbon({ placement, onPull }: BookmarkRibbonProps) {
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const reduced = useReducedMotion() ?? false;
  const open = placement !== 'closed';

  const pull = () => {
    if (!reduced && scope.current) {
      // A small tug: the silk draws down, then springs back and sways to rest.
      void animate(
        scope.current,
        { y: ['0em', '0.35em', '-0.05em', '0em'], rotate: [0, -0.8, 0.5, 0] },
        { duration: 0.7, ease: 'easeOut' },
      );
    }
    onPull();
  };

  const label =
    placement === 'here' ? 'Bookmark: this page is marked' : 'Bookmark ribbon: mark this page';

  return (
    <motion.div
      className="ribbon"
      initial={false}
      animate={{ x: placement === 'before' ? TUCKED_LEFT_X : '0em' }}
      transition={{ duration: 0.45, ease: [0.22, 0.61, 0.36, 1] }}
      data-placement={placement}
    >
      <div ref={scope} className="ribbon-tug">
        <div className="ribbon-sway">
          {open && <span className="ribbon-piece ribbon-nub" onClick={pull} aria-hidden />}
          <motion.span
            className="ribbon-piece ribbon-body"
            onClick={pull}
            aria-hidden
            initial={false}
            // Unrolls down the page from the head of the spine (transform only: no repaint).
            animate={{ scaleY: placement === 'here' ? 1 : 0, opacity: placement === 'here' ? 1 : 0 }}
            transition={{ duration: placement === 'here' ? 0.6 : 0.2, ease: 'easeOut' }}
            style={{ originY: 0, pointerEvents: placement === 'here' ? 'auto' : 'none' }}
          />
          <button type="button" className="ribbon-piece ribbon-tail" onClick={pull} aria-label={label} title={label} />
        </div>
      </div>
    </motion.div>
  );
});
