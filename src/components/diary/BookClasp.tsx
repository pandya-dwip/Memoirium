import { memo, type SVGProps } from 'react';
import { motion, type MotionValue } from 'framer-motion';
import type { BookPhase } from '@/hooks/useBookState';
import { ClaspBoss, ClaspKeeper as KeeperArt, ClaspPlate } from './Ornaments';

interface BookClaspProps {
  phase: BookPhase;
  strapAngle: MotionValue<number>;
  knobAngle: MotionValue<number>;
  claspPress: MotionValue<number>;
  /** Closed: unlock the diary. Open: fold the strap back and fasten it. */
  onActivate: () => void;
}

/**
 * The clasp: a leather strap fixed to the back board that wraps the fore-edge and ends in an
 * engraved brass plate with a turning boss. It hinges at the fore-edge, so when released it
 * swings up over the edge and comes to rest on the desk.
 */
export const BookClasp = memo(function BookClasp({ phase, strapAngle, knobAngle, claspPress, onActivate }: BookClaspProps) {
  const interactive = phase === 'closed' || phase === 'open';
  const label = phase === 'open' ? 'Close and fasten the diary' : 'Unlock the diary';

  return (
    <motion.button
      type="button"
      className="clasp"
      style={{ rotateY: strapAngle }}
      onClick={onActivate}
      disabled={!interactive}
      aria-label={label}
      title={interactive ? label : undefined}
      data-phase={phase}
    >
      <span className="clasp-face clasp-face--front">
        <span className="clasp-body">
          <span className="clasp-strap" />
          <motion.span className="clasp-plate" style={{ scale: claspPress }}>
            <ClaspPlate />
            <motion.span className="clasp-boss" style={{ rotate: knobAngle }}>
              <ClaspBoss />
            </motion.span>
            {phase === 'closed' && <span className="clasp-glint" />}
          </motion.span>
        </span>
      </span>
      <span className="clasp-face clasp-face--back">
        <span className="clasp-body">
          <span className="clasp-strap" />
          <span className="clasp-plate">
            <ClaspPlate />
          </span>
        </span>
      </span>
    </motion.button>
  );
});

/** The brass keeper on the front cover that the clasp latches into. */
export function ClaspKeeper(props: SVGProps<SVGSVGElement>) {
  return <KeeperArt {...props} />;
}
