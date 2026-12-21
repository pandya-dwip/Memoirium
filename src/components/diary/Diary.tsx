import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { motion, useTransform } from 'framer-motion';
import { useBookChoreography } from '@/hooks/useBookChoreography';
import { useBookState } from '@/hooks/useBookState';
import { resolveTurnLayout, usePageTurn, type TurnDirection } from '@/hooks/usePageTurn';
import { ASSETS } from '@/services/assets/asset.manifest';
import { BookClasp } from './BookClasp';
import { BookmarkRibbon, type RibbonPlacement } from './BookmarkRibbon';
import { DiaryCover } from './DiaryCover';
import { DiaryPages } from './DiaryPages';
import { PageFlip } from './PageFlip';
import { buildSampleSpreads, SAMPLE_INITIAL_SPREAD } from './sample-pages';

const sceneStyle = {
  '--tex-leather': `url("${ASSETS.textures.coverLeather}")`,
  '--tex-parchment': `url("${ASSETS.textures.pageParchment}")`,
} as CSSProperties;

/**
 * The diary as a physical object. Owns its physical state (closed → unlocking → opening → open
 * → closing → locking) and which spread lies open; delegates every moving part to a component.
 *
 * Interaction:
 *   clasp                        unlock (closed) / close and fasten (open)
 *   page corners, ← →            turn back / forward a page
 *   ribbon                       mark the open spread
 *   Esc                          close the diary
 */
export function Diary() {
  const spreads = useMemo(() => buildSampleSpreads(), []);
  const [phase, dispatch] = useBookState();
  const motion$ = useBookChoreography(phase, dispatch);
  const [pages, turnDispatch] = usePageTurn(spreads.length, SAMPLE_INITIAL_SPREAD);
  const [bookmark, setBookmark] = useState(SAMPLE_INITIAL_SPREAD);

  // Closed, the book is the right half of the spread; it slides to centre the spine as it opens.
  const bookX = useTransform(motion$.openProgress, [0, 1], ['-25%', '0%']);

  const isOpen = phase === 'open';
  const { turning, spread } = pages;
  const canTurn = isOpen && !turning;

  const turn = useCallback(
    (direction: TurnDirection) => {
      if (canTurn) turnDispatch({ type: 'turn', direction });
    },
    [canTurn, turnDispatch],
  );
  const finishTurn = useCallback(() => turnDispatch({ type: 'turnFinished' }), [turnDispatch]);

  const activateClasp = useCallback(() => {
    if (phase === 'closed') dispatch({ type: 'unlock' });
    else if (phase === 'open' && !turning) dispatch({ type: 'close' });
  }, [phase, turning, dispatch]);

  // Keyboard: arrows turn pages, Escape closes. Enter/Space on the clasp come free with <button>.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'ArrowRight') turn('next');
      else if (event.key === 'ArrowLeft') turn('prev');
      else if (event.key === 'Escape' && isOpen && !turning) dispatch({ type: 'close' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [turn, isOpen, turning, dispatch]);

  const layout = turning ? resolveTurnLayout(turning) : null;
  const leftSpread = spreads[layout?.staticLeftSpread ?? spread];
  const rightSpread = spreads[layout?.staticRightSpread ?? spread];
  const currentSpread = spreads[spread];
  const leafFront = layout ? spreads[layout.leafFrontSpread] : undefined;
  const leafBack = layout ? spreads[layout.leafBackSpread] : undefined;
  if (!leftSpread || !rightSpread || !currentSpread) return null;

  // The ribbon follows where the reader is heading, so it tucks away as soon as a leaf lifts.
  const visibleSpread = turning ? turning.to : spread;
  const ribbonPlacement: RibbonPlacement = !isOpen
    ? 'closed'
    : bookmark === visibleSpread
      ? 'here'
      : bookmark < visibleSpread
        ? 'before'
        : 'after';

  return (
    <section className="diary-scene" style={sceneStyle} aria-label="Memoirium, your diary" data-phase={phase}>
      <h1 className="sr-only">Memoirium</h1>
      <motion.div className="diary-book" style={{ x: bookX }}>
        <DiaryPages
          leftPage={leftSpread.left}
          rightPage={rightSpread.right}
          showLeftPage={isOpen}
          openProgress={motion$.openProgress}
          canTurnNext={canTurn && spread < spreads.length - 1}
          canTurnPrev={canTurn && spread > 0}
          onTurn={turn}
        />
        <DiaryCover coverAngle={motion$.coverAngle} openProgress={motion$.openProgress} insidePage={currentSpread.left} />
        <BookmarkRibbon placement={ribbonPlacement} onPull={() => setBookmark(spread)} />
        {turning && leafFront && leafBack && (
          <PageFlip
            key={`${turning.from}-${turning.to}`}
            direction={turning.direction}
            front={leafFront.right}
            back={leafBack.left}
            onFinished={finishTurn}
          />
        )}
        <BookClasp
          phase={phase}
          strapAngle={motion$.strapAngle}
          knobAngle={motion$.knobAngle}
          claspPress={motion$.claspPress}
          onActivate={activateClasp}
        />
      </motion.div>
    </section>
  );
}
