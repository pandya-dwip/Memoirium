import { memo } from 'react';
import { motion, useTransform, type MotionValue } from 'framer-motion';
import { DiaryPage } from './DiaryPage';
import { ClaspKeeper } from './BookClasp';
import { Flourish, GiltCorner, Medallion, MetalCorner } from './Ornaments';
import type { PageState } from '@/hooks/useDiary';
import type { DiaryDate } from '@/types/diary.types';

interface DiaryCoverProps {
  coverAngle: MotionValue<number>;
  openProgress: MotionValue<number>;
  /** The left-hand page lying on the inside of the cover as it opens: its date and entry. */
  insideDate: DiaryDate;
  insidePage: PageState | undefined;
}

const CORNERS = [
  { key: 'tl', style: { top: 0, left: 0 }, rotate: 0 },
  { key: 'tr', style: { top: 0, right: 0 }, rotate: 90 },
  { key: 'br', style: { bottom: 0, right: 0 }, rotate: 180 },
  { key: 'bl', style: { bottom: 0, left: 0 }, rotate: 270 },
] as const;

/**
 * The front board. It hinges on the spine (its left edge) and swings over to lie on the left.
 * Front face: tooled leather with the title. Back face: the inside of the board carrying the
 * left-hand page, so the page arrives with the cover as in a real book.
 */
export const DiaryCover = memo(function DiaryCover({ coverAngle, openProgress, insideDate, insidePage }: DiaryCoverProps) {
  // The outside darkens as it turns away from the candle; the inside brightens as it lands.
  const frontShade = useTransform(openProgress, [0, 0.5], [0, 0.55]);
  const backShade = useTransform(openProgress, [0.5, 1], [0.55, 0]);

  return (
    <motion.div className="cover-leaf" style={{ rotateY: coverAngle }} aria-hidden>
      <div className="cover-face cover-face--front leather">
        <div className="cover-wear" />
        <div className="cover-joint" />
        <div className="cover-stitch" />

        <div className="gilt cover-gilt-layer">
          <div className="cover-frame">
            {CORNERS.map(({ key, style, rotate }) => (
              <GiltCorner
                key={key}
                className="cover-gilt-corner"
                style={{ ...style, margin: '0.35em', transform: `rotate(${rotate}deg)` }}
              />
            ))}
          </div>
          <Medallion className="cover-medallion" />
        </div>

        <div className="cover-title-block">
          <p className="cover-title">MEMOIRIUM</p>
          <Flourish className="cover-rule gilt" />
        </div>
        <p className="cover-tagline">
          Every day, a story.
          <br />
          Every page, a memory.
        </p>

        {CORNERS.map(({ key, style, rotate }) => (
          <MetalCorner key={key} className="cover-metal-corner" style={{ ...style, transform: `rotate(${rotate}deg)` }} />
        ))}
        <ClaspKeeper className="cover-keeper" />
        <motion.div className="cover-shade" style={{ opacity: frontShade }} />
      </div>

      <div className="cover-face cover-face--back leather">
        <div className="cover-inside" />
        <div className="page-block--on-cover">
          <DiaryPage date={insideDate} page={insidePage} side="left" />
        </div>
        <motion.div className="cover-shade" style={{ opacity: backShade }} />
      </div>
    </motion.div>
  );
});
