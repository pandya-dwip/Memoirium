import { useEffect } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import type { TurnDirection } from '@/hooks/usePageTurn';
import { DiaryPage } from './DiaryPage';
import { EASE, TIMING } from './diary.motion';
import type { PageState } from '@/hooks/useDiary';
import type { DiaryDate } from '@/types/diary.types';

interface PageFlipProps {
  direction: TurnDirection;
  /** The right-hand page on the leaf's front (its date and entry). */
  front: { date: DiaryDate; page: PageState | undefined };
  /** The left-hand page on the leaf's back. */
  back: { date: DiaryDate; page: PageState | undefined };
  onFinished: () => void;
}

/**
 * A single leaf turning over the spine. Mounted for the duration of one turn.
 *
 * The leaf hinges on its gutter edge and rotates 0° → -180° (forward) or back again. Its front
 * and back are separate faces with hidden backfaces. While it moves it rises slightly toward the
 * reader, darkens as it turns from the light, and casts a shadow onto whichever page it is over.
 * All of this runs on one MotionValue, so React does not re-render mid-turn.
 */
export function PageFlip({ direction, front, back, onFinished }: PageFlipProps) {
  const reduced = useReducedMotion() ?? false;
  const forward = direction === 'next';
  const angle = useMotionValue(forward ? 0 : -180);

  // 0 = lying on the right, 1 = lying on the left.
  const progress = useTransform(angle, (a) => Math.min(Math.max(-a / 180, 0), 1));
  const lift = useTransform(progress, [0, 0.5, 1], [0, 18, 0]);
  const frontShade = useTransform(progress, [0, 0.5], [0, 0.6]);
  const backShade = useTransform(progress, [0.5, 1], [0.6, 0]);
  const rightCast = useTransform(progress, [0, 0.15, 0.5, 0.7], [0, 0.7, 0.35, 0]);
  const leftCast = useTransform(progress, [0.3, 0.5, 0.85, 1], [0, 0.35, 0.7, 0]);

  useEffect(() => {
    if (reduced) {
      angle.set(forward ? -180 : 0);
      onFinished();
      return;
    }
    let cancelled = false;
    const controls = animate(angle, forward ? -180 : 0, { duration: TIMING.pageTurn, ease: EASE.leaf });
    void controls.then(() => {
      if (!cancelled) onFinished();
    });
    return () => {
      cancelled = true;
      controls.stop();
    };
  }, [angle, forward, reduced, onFinished]);

  return (
    <>
      <motion.div className="flip-cast flip-cast--right" style={{ opacity: rightCast }} aria-hidden />
      <motion.div className="flip-cast flip-cast--left" style={{ opacity: leftCast }} aria-hidden />
      <motion.div className="flip-leaf" style={{ rotateY: angle, z: lift }} aria-hidden data-testid="page-flip">
        <div className="flip-face flip-face--front">
          <DiaryPage date={front.date} page={front.page} side="right" />
          <motion.div className="flip-shade" style={{ opacity: frontShade }} />
        </div>
        <div className="flip-face flip-face--back">
          <DiaryPage date={back.date} page={back.page} side="left" />
          <motion.div className="flip-shade" style={{ opacity: backShade }} />
        </div>
      </motion.div>
    </>
  );
}
