import { useEffect, type Dispatch } from 'react';
import {
  animate,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type AnimationPlaybackControls,
  type MotionValue,
  type ValueAnimationTransition,
} from 'framer-motion';
import { ANGLE, EASE, TIMING } from '@/components/diary/diary.motion';
import type { BookEvent, BookPhase } from './useBookState';

export interface BookMotion {
  /** rotateY of the front cover, 0 (closed) → -180 (lying open). */
  coverAngle: MotionValue<number>;
  /** 0 → 1 as the cover opens. Everything that reacts to the cover derives from this. */
  openProgress: MotionValue<number>;
  /** rotateY of the clasp strap around the fore-edge, 0 (fastened) → ANGLE.strapReleased. */
  strapAngle: MotionValue<number>;
  /** rotate of the clasp's turning boss. */
  knobAngle: MotionValue<number>;
  /** scale of the clasp plate, dips when pressed. */
  claspPress: MotionValue<number>;
}

/**
 * Drives the clasp and cover through each BookPhase and reports back when a stage finishes.
 * All motion lives in MotionValues, so React does not re-render during an animation.
 * With reduced motion the values jump to their end state and the sequence still advances.
 */
export function useBookChoreography(phase: BookPhase, dispatch: Dispatch<BookEvent>): BookMotion {
  const reduced = useReducedMotion() ?? false;
  const coverAngle = useMotionValue(0);
  const strapAngle = useMotionValue(0);
  const knobAngle = useMotionValue(0);
  const claspPress = useMotionValue(1);
  const openProgress = useTransform(coverAngle, (a) => Math.min(Math.max(-a / 180, 0), 1));

  useEffect(() => {
    let cancelled = false;
    const running: AnimationPlaybackControls[] = [];

    const run = (
      value: MotionValue<number>,
      to: number | number[],
      transition: ValueAnimationTransition<number>,
    ): Promise<void> => {
      if (reduced) {
        value.set(Array.isArray(to) ? (to[to.length - 1] ?? value.get()) : to);
        return Promise.resolve();
      }
      const controls = animate(value, to, transition);
      running.push(controls);
      return new Promise((resolve) => {
        void controls.then(() => resolve());
      });
    };
    const done = (event: BookEvent) => {
      if (!cancelled) dispatch(event);
    };

    const sequences: Partial<Record<BookPhase, () => Promise<void>>> = {
      // Press the plate, turn the boss, then the strap lifts off over the fore-edge.
      unlocking: async () => {
        await Promise.all([
          run(claspPress, [1, 0.93, 1], { duration: TIMING.claspPress, ease: EASE.mechanism }),
          run(knobAngle, ANGLE.knobUnlocked, { duration: TIMING.knobTurn, ease: 'backOut', delay: 0.06 }),
        ]);
        if (cancelled) return;
        await run(strapAngle, ANGLE.strapReleased, { duration: TIMING.strapSwing, ease: EASE.lift });
        done({ type: 'claspReleased' });
      },
      // The cover swings over the spine; it dips a hair past flat and settles.
      opening: async () => {
        await run(coverAngle, [coverAngle.get(), ANGLE.coverOpen - 2.5, ANGLE.coverOpen], {
          duration: TIMING.coverOpen,
          times: [0, 0.9, 1],
          ease: [EASE.lift, 'easeOut'],
        });
        done({ type: 'coverOpened' });
      },
      closing: async () => {
        await run(coverAngle, 0, { duration: TIMING.coverClose, ease: EASE.settle });
        done({ type: 'coverClosed' });
      },
      // Strap folds back over the cover, then the boss turns to lock.
      locking: async () => {
        await run(strapAngle, 0, { duration: TIMING.strapReturn, ease: EASE.settle });
        if (cancelled) return;
        await run(knobAngle, 0, { duration: TIMING.knobReturn, ease: EASE.mechanism });
        done({ type: 'claspFastened' });
      },
    };

    void sequences[phase]?.();

    return () => {
      cancelled = true;
      running.forEach((controls) => controls.stop());
    };
  }, [phase, reduced, dispatch, coverAngle, strapAngle, knobAngle, claspPress]);

  return { coverAngle, openProgress, strapAngle, knobAngle, claspPress };
}
